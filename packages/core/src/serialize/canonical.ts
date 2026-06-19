// serialize(tree) → canonical DocLang XML.
//
// Canonical form (Vellix-defined; the spec defines none):
//  - no XML declaration; UTF-8 + LF assumed
//  - attributes: schema order first, then remaining by codepoint; always "double" quoted
//  - empty elements (no children, no text) self-close as <name/>
//  - block content is pretty-printed (2-space indent, one child per line)
//  - inline / virtual / preserve content is emitted with NO injected whitespace
//  - element-head children are re-emitted in spec order (HEAD_RANK)
// serialize depends only on (type, attrs, children, text) — never on ids or input
// byte order — which is what makes serialize∘parse idempotent.

import {
  isElement,
  isEmpty,
  COMMENT,
  PI,
  TEXT,
  type DocNode,
  type DocTree,
} from "../model/node.js";
import { contentModelOf, headRank, isHeadType, specFor } from "../model/schema.js";
import { escapeAttr, escapeText } from "./escape.js";

const INDENT = "  ";

export function serialize(tree: DocTree): string {
  return renderNode(tree, 0);
}

function renderNode(node: DocNode, depth: number): string {
  switch (node.type) {
    case TEXT:
      return escapeText(node.text ?? "");
    case COMMENT:
      return `<!--${node.text ?? ""}-->`;
    case PI: {
      const target = node.attrs["target"] ?? "";
      const body = node.text ?? "";
      return body === "" ? `<?${target}?>` : `<?${target} ${body}?>`;
    }
  }

  const open = `<${node.type}${renderAttrs(node)}`;
  if (isEmpty(node)) return `${open}/>`;

  const model = contentModelOf(node);
  const children = orderHead(node);

  if (model === "block") {
    const inner = children
      .map((c) => `\n${INDENT.repeat(depth + 1)}${renderNode(c, depth + 1)}`)
      .join("");
    return `${open}>${inner}\n${INDENT.repeat(depth)}</${node.type}>`;
  }

  // inline, virtual, preserve (and any defensive fallthrough): no injected
  // whitespace — concatenate children directly.
  const inner = children.map((c) => renderNode(c, depth)).join("");
  return `${open}>${inner}</${node.type}>`;
}

function renderAttrs(node: DocNode): string {
  const attrs = node.attrs;
  const keys = Object.keys(attrs);
  if (keys.length === 0) return "";

  const order = specFor(node.type)?.attrOrder ?? [];
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const k of order) {
    if (k in attrs) {
      ordered.push(k);
      seen.add(k);
    }
  }
  for (const k of keys.filter((k) => !seen.has(k)).sort()) {
    ordered.push(k);
  }

  return ordered.map((k) => ` ${k}="${escapeAttr(attrs[k]!)}"`).join("");
}

/**
 * Re-emit the leading run of element-head children in spec order. Only the
 * contiguous head-element prefix is sorted; body children keep document order.
 * Array.prototype.sort is stable (ES2019+), so equal-rank items (e.g. the four
 * <location>s) keep their relative order.
 */
function orderHead(node: DocNode): DocNode[] {
  const children = node.children!;
  let i = 0;
  while (i < children.length) {
    const c = children[i]!;
    if (!isElement(c) || !isHeadType(c.type)) break;
    i++;
  }
  if (i <= 1) return children;
  const head = children
    .slice(0, i)
    .sort((a, b) => headRank(a.type) - headRank(b.type));
  return head.concat(children.slice(i));
}
