import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parse } from "../src/parse/build-tree.js";
import { StructuralValidator } from "../src/validate/structural.js";
import { createEngine } from "../src/engine/engine.js";
import { makeText } from "../src/model/node.js";
import { findFirst } from "./helpers.js";

const here = dirname(fileURLToPath(import.meta.url));
const base = join(here, "fixtures/doclang");
const validator = new StructuralValidator();

const validate = (file: string) => validator.validateTree(parse(readFileSync(file, "utf8")));

describe("StructuralValidator — valid fixtures pass", () => {
  const files = readdirSync(join(base, "valid")).filter((f) => f.endsWith(".dclg.xml"));
  for (const f of files) {
    it(`no errors: ${f}`, () => {
      const result = validate(join(base, "valid", f));
      expect(result.issues.filter((i) => i.severity === "error")).toEqual([]);
      expect(result.ok).toBe(true);
    });
  }
});

describe("StructuralValidator — invalid fixtures fail", () => {
  const expectedCode: Record<string, string> = {
    nok_xref_and_href: "xref_href_exclusive",
    nok_location_count_two: "location_count",
    nok_location_count_five: "location_count",
    nok_heading_level_zero: "bad_level",
    nok_heading_level_non_numeric: "bad_level",
    nok_table_unequal_columns: "table_not_rectangular",
    nok_href_missing_uri: "missing_attr",
    nok_thread_missing_thread_id: "missing_attr",
    nok_layer_after_location: "head_order",
    nok_old_version: "unsupported_version",
  };
  for (const [name, code] of Object.entries(expectedCode)) {
    it(`flags ${code}: ${name}`, () => {
      const result = validate(join(base, "invalid", `${name}.dclg.xml`));
      expect(result.ok).toBe(false);
      expect(result.issues.some((i) => i.severity === "error" && i.code === code)).toBe(true);
    });
  }
});

describe("validateOnApply gate", () => {
  it("rolls back and throws when an op would create an invalid tree", () => {
    const doc = '<doclang xmlns="https://www.doclang.ai/ns/v0"><heading level="1">Hi</heading></doclang>';
    const e = createEngine(doc); // validateOnApply defaults true
    const before = e.serialize();
    const heading = findFirst(e.tree(), (n) => n.type === "heading")!;
    expect(() =>
      e.apply({ ops: [{ kind: "setAttr", nodeId: heading.id, key: "level", value: "0" }], origin: "ai" }),
    ).toThrow(/validation/i);
    expect(e.serialize()).toBe(before);
  });

  it("allows a valid edit through the gate", () => {
    const doc = '<doclang xmlns="https://www.doclang.ai/ns/v0"><text>hi</text></doclang>';
    const e = createEngine(doc);
    const t = findFirst(e.tree(), (n) => n.text === "hi")!;
    e.apply({ ops: [{ kind: "updateText", nodeId: t.id, text: "bye" }], origin: "human" });
    expect(e.serialize()).toContain("<text>bye</text>");
  });

  it("validate(batch) pre-flights without mutating", () => {
    const doc = '<doclang xmlns="https://www.doclang.ai/ns/v0"><text>hi</text></doclang>';
    const e = createEngine(doc);
    const before = e.serialize();
    const root = e.tree();
    const result = e.validate({
      ops: [{ kind: "insertNode", parentId: root.id, index: 0, node: makeText("x") }],
      origin: "ai",
    });
    expect(result.ok).toBe(true);
    expect(e.serialize()).toBe(before); // unchanged
  });
});
