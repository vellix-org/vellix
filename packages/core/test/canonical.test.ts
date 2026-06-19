import { describe, it, expect } from "vitest";
import { canonicalize } from "../src/canonicalize.js";
import { escapeAttr, escapeText } from "../src/serialize/escape.js";

const wrap = (body: string) =>
  canonicalize(`<doclang xmlns="https://www.doclang.ai/ns/v0">${body}</doclang>`);

describe("canonical escaping", () => {
  it("escapes & < > in text, killing the ]]> hazard", () => {
    expect(escapeText('a ]]> b & c < d')).toBe("a ]]&gt; b &amp; c &lt; d");
  });

  it("escapes & < \" and whitespace control chars in attributes", () => {
    expect(escapeAttr('x"&<\t\n\r')).toBe("x&quot;&amp;&lt;&#9;&#10;&#13;");
  });

  it("re-encodes CDATA content as escaped text (never emits CDATA)", () => {
    const out = wrap("<code><![CDATA[<b>hi</b>]]></code>");
    expect(out).toContain("<code>&lt;b&gt;hi&lt;/b&gt;</code>");
    expect(out).not.toContain("CDATA");
  });
});

describe("canonical structure", () => {
  it("self-closes empty elements", () => {
    expect(wrap("<group></group>")).toContain("<group/>");
  });

  it("orders known attributes by schema, value before resolution", () => {
    const out = wrap('<picture><location resolution="72" value="10"/><src uri="a"/></picture>');
    expect(out).toContain('<location value="10" resolution="72"/>');
  });

  it("always emits xmlns then version on the root", () => {
    const out = canonicalize("<doclang><text>x</text></doclang>");
    expect(out.startsWith('<doclang xmlns="https://www.doclang.ai/ns/v0" version="0.6">')).toBe(
      true,
    );
  });

  it("sorts unknown attributes by codepoint after known ones", () => {
    const out = wrap('<picture><src uri="a" data-b="2" data-a="1"/></picture>');
    expect(out).toContain('<src uri="a" data-a="1" data-b="2"/>');
  });
});
