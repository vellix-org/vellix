// Map a marked token stream to DocLang DocNodes. Block tokens become semantic
// elements; inline tokens become text runs and inline-formatting nodes. The
// result is ordinary DocLang that validates and canonicalizes like any other.
//
// marked's Token union carries a `Generic` fallback, so a `.type` switch narrows
// to `Specific | Generic`; we cast to the specific token type in each branch.

import { makeElement, makeText, type DocNode } from "@vellix/core";
import { marked, type Token, type Tokens } from "marked";

export function blocksFromMarkdown(md: string): DocNode[] {
  return blocks(marked.lexer(md));
}

function blocks(tokens: readonly Token[]): DocNode[] {
  const out: DocNode[] = [];
  for (const tk of tokens) {
    switch (tk.type) {
      case "heading": {
        const h = tk as Tokens.Heading;
        out.push(makeElement("heading", { level: String(h.depth) }, inline(h.tokens)));
        break;
      }
      case "paragraph":
        out.push(makeElement("text", {}, inline((tk as Tokens.Paragraph).tokens)));
        break;
      case "text":
        out.push(makeElement("text", {}, inlineFromText(tk as Tokens.Text)));
        break;
      case "code":
        out.push(codeBlock(tk as Tokens.Code));
        break;
      case "blockquote":
        out.push(makeElement("group", {}, blocks((tk as Tokens.Blockquote).tokens)));
        break;
      case "list":
        out.push(listBlock(tk as Tokens.List));
        break;
      case "table":
        out.push(tableBlock(tk as Tokens.Table));
        break;
      case "hr":
        out.push(makeElement("page_break"));
        break;
      // space / html / def — nothing to emit
    }
  }
  return out;
}

function inline(tokens: readonly Token[] | undefined): DocNode[] {
  const out: DocNode[] = [];
  for (const tk of tokens ?? []) {
    switch (tk.type) {
      case "text":
      case "escape":
        out.push(...inlineFromText(tk as Tokens.Text));
        break;
      case "strong":
        out.push(makeElement("bold", {}, inline((tk as Tokens.Strong).tokens)));
        break;
      case "em":
        out.push(makeElement("italic", {}, inline((tk as Tokens.Em).tokens)));
        break;
      case "del":
        out.push(makeElement("strikethrough", {}, inline((tk as Tokens.Del).tokens)));
        break;
      case "codespan":
        out.push(makeElement("code", {}, [makeText(decodeEntities((tk as Tokens.Codespan).text))]));
        break;
      case "link": {
        const link = tk as Tokens.Link;
        out.push(
          makeElement("text", {}, [makeElement("href", { uri: link.href }), ...inline(link.tokens)]),
        );
        break;
      }
      case "image":
        out.push(makeElement("picture", {}, [makeElement("src", { uri: (tk as Tokens.Image).href })]));
        break;
      // br / html — skipped
    }
  }
  return out;
}

function inlineFromText(tk: Tokens.Text): DocNode[] {
  if (tk.tokens !== undefined && tk.tokens.length > 0) return inline(tk.tokens);
  return [makeText(decodeEntities(tk.text))];
}

function codeBlock(tk: Tokens.Code): DocNode {
  const children: DocNode[] = [];
  if (tk.lang) children.push(makeElement("label", { value: tk.lang }));
  children.push(makeElement("content", {}, [makeText(tk.text)]));
  return makeElement("code", {}, children);
}

function listBlock(tk: Tokens.List): DocNode {
  const cls = tk.ordered ? "ordered" : "unordered";
  const children: DocNode[] = [];
  for (const item of tk.items) {
    const ldivChildren: DocNode[] = [];
    if (item.task) {
      ldivChildren.push(
        makeElement("marker", {}, [
          makeElement("checkbox", { class: item.checked ? "selected" : "unselected" }),
        ]),
      );
    }
    children.push(makeElement("ldiv", {}, ldivChildren));
    children.push(...itemContent(item.tokens));
  }
  return makeElement("list", { class: cls }, children);
}

function itemContent(tokens: readonly Token[]): DocNode[] {
  const out: DocNode[] = [];
  for (const tk of tokens) {
    if (tk.type === "text") out.push(makeElement("text", {}, inlineFromText(tk as Tokens.Text)));
    else if (tk.type === "list") out.push(listBlock(tk as Tokens.List));
    else out.push(...blocks([tk]));
  }
  return out;
}

function tableBlock(tk: Tokens.Table): DocNode {
  const rows: DocNode[] = [];
  for (const cell of tk.header) {
    rows.push(makeElement("ched"), makeElement("text", {}, inline(cell.tokens)));
  }
  rows.push(makeElement("nl"));
  for (const row of tk.rows) {
    for (const cell of row) {
      rows.push(makeElement("fcel"), makeElement("text", {}, inline(cell.tokens)));
    }
    rows.push(makeElement("nl"));
  }
  return makeElement("table", {}, rows);
}

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, body: string) => {
    if (body[0] === "#") {
      const hex = body[1] === "x" || body[1] === "X";
      const cp = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isNaN(cp) ? m : String.fromCodePoint(cp);
    }
    return NAMED[body] ?? m;
  });
}
