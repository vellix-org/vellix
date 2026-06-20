import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  parse,
  serialize,
  canonicalize,
  createEngine,
  StructuralValidator,
  type DocNode,
} from "@vellix/core";
import { importMarkdownToTree, importMarkdownBatch } from "@vellix/io";

const here = dirname(fileURLToPath(import.meta.url));
const md = readFileSync(join(here, "fixtures/sample.md"), "utf8");
const golden = readFileSync(join(here, "fixtures/sample.canonical.xml"), "utf8");

function stripIds(node: DocNode): unknown {
  const out: Record<string, unknown> = { type: node.type, attrs: { ...node.attrs } };
  if (node.children) out["children"] = node.children.map(stripIds);
  if (node.text !== undefined) out["text"] = node.text;
  return out;
}

describe("importMarkdownToTree", () => {
  const tree = importMarkdownToTree(md);

  it("produces a doclang root with defaulted namespace/version", () => {
    expect(tree.type).toBe("doclang");
    expect(tree.attrs["xmlns"]).toBe("https://www.doclang.ai/ns/v0");
    expect(tree.attrs["version"]).toBe("0.6");
  });

  it("produces structurally valid DocLang (no errors)", () => {
    const result = new StructuralValidator().validateTree(tree);
    expect(result.issues.filter((i) => i.severity === "error")).toEqual([]);
  });

  it("serializes to the committed golden", () => {
    expect(serialize(tree)).toBe(golden);
  });

  it("is canonical and round-trips through parse", () => {
    const xml = serialize(tree);
    expect(canonicalize(xml)).toBe(xml);
    expect(stripIds(parse(xml))).toEqual(stripIds(tree));
  });

  it("maps an inline link to a nested <text> with href", () => {
    expect(serialize(tree)).toContain('<text><href uri="https://doclang.ai"/>the spec</text>');
  });

  it("maps task-list items to checkbox markers", () => {
    const xml = serialize(tree);
    expect(xml).toContain('<checkbox class="selected"/>');
    expect(xml).toContain('<checkbox class="unselected"/>');
  });

  it("maps a fenced code block to label + content", () => {
    expect(serialize(tree)).toContain('<code><label value="ts"/><content>const x: number = 1;</content></code>');
  });

  it("maps a markdown table to a rectangular OTSL table", () => {
    expect(serialize(tree)).toContain("<table><ched/>");
  });
});

describe("importMarkdownBatch", () => {
  it("inserts parsed blocks into an existing document via the engine", () => {
    const engine = createEngine('<doclang xmlns="https://www.doclang.ai/ns/v0"></doclang>');
    const batch = importMarkdownBatch("# Title\n\nHello **world**.", engine.tree().id);
    expect(batch.origin).toBe("import");
    expect(batch.ops.every((o) => o.kind === "insertNode")).toBe(true);
    engine.apply(batch);
    const xml = engine.serialize();
    expect(xml).toContain('<heading level="1">Title</heading>');
    expect(xml).toContain("<text>Hello <bold>world</bold>.</text>");
  });
});
