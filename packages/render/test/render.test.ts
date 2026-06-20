import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parse, TEXT, type DocNode } from "@vellix/core";
import { render, renderToHtmlDocument, resolveTheme } from "@vellix/render";

const here = dirname(fileURLToPath(import.meta.url));
const validDir = join(here, "../../core/test/fixtures/doclang/valid");
const goldenDir = join(here, "fixtures/golden");
const files = readdirSync(validDir).filter((f) => f.endsWith(".dclg.xml"));
const theme = resolveTheme("default");

const read = (f: string) => readFileSync(join(validDir, f), "utf8");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Metadata that is intentionally not part of the rendered view.
const META = new Set(["label", "thread", "xref", "href", "layer", "location", "custom"]);
function renderableTexts(node: DocNode, acc: string[] = []): string[] {
  if (node.type === "head" || META.has(node.type)) return acc;
  if (node.type === TEXT) {
    if (node.text && node.text.trim() !== "") acc.push(node.text);
    return acc;
  }
  for (const c of node.children ?? []) renderableTexts(c, acc);
  return acc;
}

describe("render — golden HTML (drift guard)", () => {
  for (const f of files) {
    const name = f.replace(/\.dclg\.xml$/, "");
    it(`matches golden: ${name}`, () => {
      const golden = readFileSync(join(goldenDir, `${name}.html`), "utf8");
      expect(render(parse(read(f)), theme).html).toBe(golden);
    });
  }
});

describe("render — invariants", () => {
  it("is a pure function of (tree, theme)", () => {
    const tree = parse(read("ok_comprehensive.dclg.xml"));
    expect(render(tree, theme).html).toBe(render(tree, theme).html);
  });

  it("emits no session ids", () => {
    const html = render(parse(read("ok_comprehensive.dclg.xml")), theme).html;
    expect(html).not.toMatch(/_vlx\d/);
  });

  it("drops no renderable text content", () => {
    for (const f of files) {
      const tree = parse(read(f));
      const html = render(tree, theme).html;
      for (const t of renderableTexts(tree)) {
        expect(html, `${f}: "${t}" missing`).toContain(esc(t));
      }
    }
  });

  it("result.css is the resolved theme stylesheet", () => {
    expect(render(parse("<doclang><text>x</text></doclang>"), theme).css).toBe(theme.css);
  });
});

describe("render — structure", () => {
  it("maps heading@level to h1..h6 and clamps", () => {
    const xml =
      '<doclang xmlns="https://www.doclang.ai/ns/v0"><heading level="2">A</heading><heading level="9">B</heading></doclang>';
    const html = render(parse(xml), theme).html;
    expect(html).toContain("<h2 class=\"vlx-heading\">A</h2>");
    expect(html).toContain("<h6 class=\"vlx-heading\">B</h6>");
  });

  it("renders an href element-head item as a link", () => {
    const xml =
      '<doclang xmlns="https://www.doclang.ai/ns/v0"><text><href uri="https://x.test"/>go</text></doclang>';
    const html = render(parse(xml), theme).html;
    expect(html).toContain('<a class="vlx-link" href="https://x.test">go</a>');
  });

  it("decodes OTSL spans into colspan", () => {
    const xml =
      '<doclang xmlns="https://www.doclang.ai/ns/v0"><table><fcel/>A<fcel/>B<nl/><fcel/>C<lcel/>D<nl/></table></doclang>';
    const html = render(parse(xml), theme).html;
    expect(html).toContain('colspan="2"');
  });

  it("escapes HTML special characters in text", () => {
    const xml = '<doclang xmlns="https://www.doclang.ai/ns/v0"><text>a &amp; b &lt; c</text></doclang>';
    const html = render(parse(xml), theme).html;
    expect(html).toContain("a &amp; b &lt; c");
  });
});

describe("theme + resolveTheme", () => {
  it("resolves the built-in default theme with a compiled stylesheet", () => {
    const t = resolveTheme("default");
    expect(t.name).toBe("default");
    expect(t.css).toContain(".vlx-doc");
    expect(t.css).toContain("--vlx-color-link");
  });

  it("throws on an unknown theme name", () => {
    expect(() => resolveTheme("nope")).toThrow(/unknown theme/);
  });

  it("renderToHtmlDocument inlines the stylesheet", () => {
    const doc = renderToHtmlDocument(parse("<doclang><text>hi</text></doclang>"), theme);
    expect(doc).toContain("<style>");
    expect(doc).toContain(".vlx-doc");
    expect(doc).toContain("<p class=\"vlx-text\">hi</p>");
  });
});
