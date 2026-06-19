// DocLang v0.6 vocabulary as data.
//
// This table drives BOTH canonical serialization (whitespace + attribute order +
// element-head ordering) and structural validation. It is deliberately the single
// place where "what DocLang elements mean" lives, so the rest of core stays generic
// and unknown elements round-trip untouched.

import { TEXT, COMMENT, PI, type ContentModel, type DocNode } from "./node.js";

export const DOCLANG_NS = "https://www.doclang.ai/ns/v0";
export const DOCLANG_VERSION = "0.6";

export interface ElementSpec {
  content: ContentModel;
  /** Member of the ordered "element head" set (label, thread, …). */
  isHead?: boolean;
  /** Canonical ordering for known attributes; the rest sort by codepoint after. */
  attrOrder?: readonly string[];
  /** Attributes that must be present (structural validation). */
  requiredAttrs?: readonly string[];
}

// Element-head ordering (spec §"element head"):
//   label → thread → (xref | href) → layer → location×4 → caption → custom
export const HEAD_RANK: Readonly<Record<string, number>> = {
  label: 0,
  thread: 1,
  xref: 2,
  href: 2,
  layer: 3,
  location: 4,
  caption: 5,
  custom: 6,
};

const E = (
  content: ContentModel,
  extra: Omit<ElementSpec, "content"> = {},
): ElementSpec => ({ content, ...extra });

export const SCHEMA: Readonly<Record<string, ElementSpec>> = {
  // root + document metadata
  doclang: E("block", { attrOrder: ["xmlns", "version"] }),
  head: E("block"),
  default_resolution: E("empty", { attrOrder: ["width", "height"] }),

  // structural containers
  group: E("block"),
  field_region: E("block"),
  field_item: E("block"),
  picture: E("block"),
  index: E("block"),
  footnote: E("block"),

  // block-ish leaf containers with their own whitespace rules
  list: E("virtual", { attrOrder: ["class"] }),
  table: E("virtual"),
  code: E("virtual"),
  content: E("preserve"),

  // inline / mixed-content text
  heading: E("inline", { attrOrder: ["level"], requiredAttrs: [] }),
  field_heading: E("inline", { attrOrder: ["level"] }),
  text: E("inline"),
  key: E("inline"),
  value: E("inline", { attrOrder: ["class"] }),
  marker: E("inline"),
  hint: E("inline"),
  page_header: E("inline"),
  page_footer: E("inline"),
  formula: E("inline"),
  ldiv: E("inline"),

  // inline formatting
  bold: E("inline"),
  italic: E("inline"),
  underline: E("inline"),
  strikethrough: E("inline"),
  superscript: E("inline"),
  subscript: E("inline"),
  rtl: E("inline"),
  handwriting: E("inline"),

  // element-head items
  label: E("empty", { isHead: true, attrOrder: ["value"], requiredAttrs: ["value"] }),
  thread: E("empty", { isHead: true, attrOrder: ["thread_id"], requiredAttrs: ["thread_id"] }),
  xref: E("empty", { isHead: true, attrOrder: ["thread_id"], requiredAttrs: ["thread_id"] }),
  href: E("empty", { isHead: true, attrOrder: ["uri"], requiredAttrs: ["uri"] }),
  layer: E("empty", { isHead: true, attrOrder: ["value"] }),
  location: E("empty", {
    isHead: true,
    attrOrder: ["value", "resolution"],
    requiredAttrs: ["value"],
  }),
  caption: E("inline", { isHead: true }),
  custom: E("block", { isHead: true }),

  // picture body / other property elements
  src: E("empty", { attrOrder: ["uri"], requiredAttrs: ["uri"] }),
  checkbox: E("empty", { attrOrder: ["class"] }),

  // OTSL structural tokens
  fcel: E("empty"),
  ecel: E("empty"),
  ched: E("empty"),
  rhed: E("empty"),
  corn: E("empty"),
  srow: E("empty"),
  lcel: E("empty"),
  ucel: E("empty"),
  xcel: E("empty"),
  nl: E("empty"),

  // page flow
  page_break: E("empty"),
};

export function specFor(type: string): ElementSpec | undefined {
  return SCHEMA[type];
}

export function isHeadType(type: string): boolean {
  return type in HEAD_RANK;
}

export function headRank(type: string): number {
  const r = HEAD_RANK[type];
  return r === undefined ? Number.POSITIVE_INFINITY : r;
}

const WS_RE = /^[\s]*$/;

function hasNonWhitespaceText(node: DocNode): boolean {
  const children = node.children;
  if (children === undefined) return false;
  for (const c of children) {
    if (c.type === TEXT && c.text !== undefined && !WS_RE.test(c.text)) return true;
  }
  return false;
}

/**
 * The effective content model for a node, resolving unknown elements conservatively:
 *  - known element       → its schema content model
 *  - unknown w/ raw text  → "preserve" (never reflow text we don't understand)
 *  - unknown, elements    → "block" (safe to pretty-print element-only content)
 *  - unknown, empty       → "empty"
 * Reserved #-types are treated as preserve (they are leaves carrying text).
 */
export function contentModelOf(node: DocNode): ContentModel {
  const t = node.type;
  if (t === TEXT || t === COMMENT || t === PI) return "preserve";
  const known = SCHEMA[t];
  if (known !== undefined) return known.content;
  if (hasNonWhitespaceText(node)) return "preserve";
  const children = node.children;
  if (children === undefined || children.length === 0) return "empty";
  return "block";
}
