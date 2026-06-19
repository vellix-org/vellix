import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createEngine } from "../src/engine/engine.js";
import { makeElement, makeText, TEXT, isElement, type DocNode } from "../src/model/node.js";
import type { Operation } from "../src/ops/types.js";
import { walk, findFirst } from "./helpers.js";

const here = dirname(fileURLToPath(import.meta.url));
const validDir = join(here, "fixtures/doclang/valid");

const DOC =
  '<doclang xmlns="https://www.doclang.ai/ns/v0">' +
  "<heading level=\"1\">Hello</heading><text>world</text></doclang>";

describe("engine — single operations + undo", () => {
  it("updateText changes a #text run and undo restores byte-for-byte", () => {
    const e = createEngine(DOC);
    const before = e.serialize();
    const textNode = findFirst(e.tree(), (n) => n.type === TEXT && n.text === "world")!;
    e.apply({ ops: [{ kind: "updateText", nodeId: textNode.id, text: "earth" }], origin: "human" });
    expect(e.serialize()).toContain("<text>earth</text>");
    expect(e.undo()).toBe(true);
    expect(e.serialize()).toBe(before);
  });

  it("setAttr overwrites, and its inverse restores the prior value", () => {
    const e = createEngine(DOC);
    const before = e.serialize();
    const heading = findFirst(e.tree(), (n) => n.type === "heading")!;
    e.apply({ ops: [{ kind: "setAttr", nodeId: heading.id, key: "level", value: "2" }], origin: "human" });
    expect(e.serialize()).toContain('<heading level="2">');
    e.undo();
    expect(e.serialize()).toBe(before);
  });

  it("setAttr removing an attribute restores 'absent' on undo (null inverse)", () => {
    const e = createEngine(DOC);
    const before = e.serialize();
    const heading = findFirst(e.tree(), (n) => n.type === "heading")!;
    e.apply({ ops: [{ kind: "setAttr", nodeId: heading.id, key: "level", value: null }], origin: "human" });
    expect(e.serialize()).toContain("<heading>");
    expect(e.serialize()).not.toContain("level=");
    e.undo();
    expect(e.serialize()).toBe(before);
  });

  it("insertNode then undo removes it", () => {
    const e = createEngine(DOC);
    const before = e.serialize();
    const root = e.tree();
    e.apply({
      ops: [{ kind: "insertNode", parentId: root.id, index: 1, node: makeElement("text", {}, [makeText("inserted")]) }],
      origin: "ai",
    });
    expect(e.serialize()).toContain("<text>inserted</text>");
    e.undo();
    expect(e.serialize()).toBe(before);
  });

  it("deleteNode then undo restores the subtree at its slot", () => {
    const e = createEngine(DOC);
    const before = e.serialize();
    const heading = findFirst(e.tree(), (n) => n.type === "heading")!;
    e.apply({ ops: [{ kind: "deleteNode", nodeId: heading.id }], origin: "human" });
    expect(e.serialize()).not.toContain("<heading");
    e.undo();
    expect(e.serialize()).toBe(before);
  });

  it("cannot delete the root", () => {
    const e = createEngine(DOC);
    expect(() =>
      e.apply({ ops: [{ kind: "deleteNode", nodeId: e.tree().id }], origin: "human" }),
    ).toThrow();
  });
});

describe("engine — transactions and history", () => {
  it("a batch with one failing op leaves the tree byte-identical", () => {
    const e = createEngine(DOC);
    const before = e.serialize();
    const heading = findFirst(e.tree(), (n) => n.type === "heading")!;
    expect(() =>
      e.apply({
        ops: [
          { kind: "setAttr", nodeId: heading.id, key: "level", value: "9" },
          { kind: "updateText", nodeId: "does-not-exist", text: "x" },
        ],
        origin: "human",
      }),
    ).toThrow();
    expect(e.serialize()).toBe(before);
    expect(e.undo()).toBe(false); // nothing was recorded
  });

  it("undo/redo round-trips a sequence", () => {
    const e = createEngine(DOC);
    const s0 = e.serialize();
    const h = findFirst(e.tree(), (n) => n.type === "heading")!;
    e.apply({ ops: [{ kind: "setAttr", nodeId: h.id, key: "level", value: "3" }], origin: "human" });
    const s1 = e.serialize();
    expect(e.undo()).toBe(true);
    expect(e.serialize()).toBe(s0);
    expect(e.redo()).toBe(true);
    expect(e.serialize()).toBe(s1);
    expect(e.redo()).toBe(false);
  });
});

// --- fast-check invertibility property ----------------------------------------

type OpSpec =
  | { t: "updateText"; sel: number; text: string }
  | { t: "setAttr"; sel: number; key: string; val: string | null }
  | { t: "insertNode"; sel: number; idx: number; payload: number }
  | { t: "deleteNode"; sel: number };

const opSpec: fc.Arbitrary<OpSpec> = fc.oneof(
  fc.record({ t: fc.constant("updateText" as const), sel: fc.nat(), text: fc.string({ maxLength: 10 }) }),
  fc.record({
    t: fc.constant("setAttr" as const),
    sel: fc.nat(),
    key: fc.constantFrom("data-x", "level", "class"),
    val: fc.option(fc.string({ maxLength: 6 }), { nil: null }),
  }),
  fc.record({ t: fc.constant("insertNode" as const), sel: fc.nat(), idx: fc.nat(), payload: fc.nat() }),
  fc.record({ t: fc.constant("deleteNode" as const), sel: fc.nat() }),
);

function pick<T>(arr: T[], sel: number): T | undefined {
  return arr.length === 0 ? undefined : arr[sel % arr.length]!;
}

function buildPayload(n: number): DocNode {
  return n % 2 === 0 ? makeText("X") : makeElement("text", {}, [makeText("Y")]);
}

function toOperation(spec: OpSpec, tree: DocNode): Operation | undefined {
  const nodes = walk(tree);
  const texts = nodes.filter((n) => n.type === TEXT);
  const elements = nodes.filter((n) => isElement(n));
  const nonRoot = nodes.slice(1);
  switch (spec.t) {
    case "updateText": {
      const n = pick(texts, spec.sel);
      return n ? { kind: "updateText", nodeId: n.id, text: spec.text } : undefined;
    }
    case "setAttr": {
      const n = pick(elements, spec.sel);
      return n ? { kind: "setAttr", nodeId: n.id, key: spec.key, value: spec.val } : undefined;
    }
    case "insertNode": {
      const parent = pick(elements, spec.sel);
      if (!parent) return undefined;
      const len = parent.children?.length ?? 0;
      return { kind: "insertNode", parentId: parent.id, index: spec.idx % (len + 1), node: buildPayload(spec.payload) };
    }
    case "deleteNode": {
      const n = pick(nonRoot, spec.sel);
      return n ? { kind: "deleteNode", nodeId: n.id } : undefined;
    }
  }
}

describe("engine — invertibility property (fast-check)", () => {
  const fixtures = readdirSync(validDir)
    .filter((f) => f.endsWith(".dclg.xml"))
    .map((f) => readFileSync(join(validDir, f), "utf8"));

  it("apply→undo restores serialize() exactly; redo replays it", () => {
    fc.assert(
      fc.property(fc.nat({ max: fixtures.length - 1 }), fc.array(opSpec, { minLength: 1, maxLength: 4 }), (fi, specs) => {
        // This property exercises operation/undo mechanics, so it deliberately
        // disables validation (random ops may produce structurally-invalid trees).
        const e = createEngine(fixtures[fi]!, { validateOnApply: false });
        const before = e.serialize();
        const ops = specs.map((s) => toOperation(s, e.tree())).filter((o): o is Operation => o !== undefined);
        if (ops.length === 0) return true;

        let after: string;
        try {
          e.apply({ ops, origin: "ai" });
          after = e.serialize();
        } catch {
          // Atomic rollback: a failed batch must leave the tree untouched.
          expect(e.serialize()).toBe(before);
          return true;
        }

        expect(e.undo()).toBe(true);
        expect(e.serialize()).toBe(before);
        expect(e.redo()).toBe(true);
        expect(e.serialize()).toBe(after);
        expect(e.undo()).toBe(true);
        expect(e.serialize()).toBe(before);
        return true;
      }),
      { numRuns: 300 },
    );
  });
});
