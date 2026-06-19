// parse(xml) — the canonical entry point that turns DocLang XML into a fully
// normalized DocTree. "Fully normalized" means: whitespace resolved per content
// model, entities/CDATA decoded, the XML declaration dropped, the root namespace
// and version defaulted, and session-local ids minted. Because parse normalizes,
// serialize∘parse is idempotent and round-trip-modulo-ids holds.

import {
  makeComment,
  makeElement,
  makePI,
  makeText,
  TEXT,
  isElement,
  type DocNode,
  type DocTree,
} from "../model/node.js";
import {
  contentModelOf,
  isHeadType,
  DOCLANG_NS,
  DOCLANG_VERSION,
} from "../model/schema.js";
import { ParseError } from "../errors.js";
import { readXml } from "./xml-reader.js";

export function parse(xml: string): DocTree {
  const root = buildRaw(xml);
  normalizeTree(root);
  defaultRootAttrs(root);
  return root;
}

// --- stage 1: faithful raw tree ------------------------------------------------

function buildRaw(xml: string): DocNode {
  const holder = makeElement("#root", {}, []);
  const stack: DocNode[] = [holder];

  const top = (): DocNode => {
    const t = stack[stack.length - 1];
    // stack is never empty: holder stays at the bottom.
    return t as DocNode;
  };

  readXml(xml, {
    onOpen(name, attrs) {
      const el = makeElement(name, { ...attrs }, []);
      top().children!.push(el);
      stack.push(el);
    },
    onClose() {
      if (stack.length > 1) stack.pop();
    },
    onText(text) {
      appendText(top(), text);
    },
    onComment(text) {
      top().children!.push(makeComment(text));
    },
    onPI(target, body) {
      top().children!.push(makePI(target, body));
    },
  });

  const rootEl = holder.children!.find(isElement);
  if (rootEl === undefined) {
    throw new ParseError("document has no root element");
  }
  return rootEl;
}

/** Merge adjacent character data (incl. CDATA) into a single #text node. */
function appendText(parent: DocNode, text: string): void {
  const children = parent.children!;
  const last = children[children.length - 1];
  if (last !== undefined && last.type === TEXT) {
    last.text = (last.text ?? "") + text;
  } else {
    children.push(makeText(text));
  }
}

// --- stage 2: whitespace normalization ----------------------------------------

const WS_RUN = /[ \t\r\n]+/g;
const WS_ONLY = /^[ \t\r\n]*$/;
const WS_LEAD = /^[ \t\r\n]+/;
const WS_TRAIL = /[ \t\r\n]+$/;

function collapse(s: string): string {
  return s.replace(WS_RUN, " ");
}

function normalizeTree(node: DocNode): void {
  const children = node.children;
  if (children === undefined) return;

  const model = contentModelOf(node);

  // Preserve: character data is verbatim; descendants are left untouched.
  if (model === "preserve") return;

  // Normalize element children first (each by its own model), then this level.
  for (const child of children) {
    if (child.children !== undefined) normalizeTree(child);
  }

  switch (model) {
    case "block":
      normalizeBlock(node);
      break;
    case "inline":
      normalizeInline(node);
      break;
    case "virtual":
      normalizeVirtual(node);
      break;
    // "empty" and any other: nothing to do.
  }
}

/** Drop whitespace-only text between block children. */
function normalizeBlock(node: DocNode): void {
  node.children = node.children!.filter(
    (c) => !(c.type === TEXT && c.text !== undefined && WS_ONLY.test(c.text)),
  );
}

/**
 * Inline: the leading element-head region is whitespace-insignificant (head items
 * are structural, not rendered text), so whitespace there is dropped. The body is
 * true inline content: collapse internal whitespace runs to a single space, then
 * trim only the body's outer edges (so word-separating spaces around inline
 * elements survive). Treating the head region this way is what makes two documents
 * that differ only in head-item whitespace canonicalize to identical bytes.
 */
function normalizeInline(node: DocNode): void {
  const ch = node.children!;

  // Head region: a leading run of head-type elements and whitespace-only text.
  let b = 0;
  while (b < ch.length) {
    const c = ch[b]!;
    const isHeadEl = isElement(c) && isHeadType(c.type);
    const isWsText = c.type === TEXT && c.text !== undefined && WS_ONLY.test(c.text);
    if (isHeadEl || isWsText) b++;
    else break;
  }
  const head = ch.slice(0, b).filter((c) => c.type !== TEXT); // drop head-region whitespace
  const body = ch.slice(b);

  for (const c of body) {
    if (c.type === TEXT && c.text !== undefined) c.text = collapse(c.text);
  }
  if (body.length > 0) {
    const first = body[0]!;
    if (first.type === TEXT && first.text !== undefined) {
      first.text = first.text.replace(WS_LEAD, "");
    }
    const last = body[body.length - 1]!;
    if (last.type === TEXT && last.text !== undefined) {
      last.text = last.text.replace(WS_TRAIL, "");
    }
  }

  node.children = head.concat(body.filter((c) => !(c.type === TEXT && c.text === "")));
}

/**
 * Virtual text: each raw run between tokens/elements is collapsed and trimmed on
 * both edges (runs are not space-joined across tokens); empty runs are dropped.
 */
function normalizeVirtual(node: DocNode): void {
  const out: DocNode[] = [];
  for (const c of node.children!) {
    if (c.type === TEXT && c.text !== undefined) {
      const t = collapse(c.text).replace(WS_LEAD, "").replace(WS_TRAIL, "");
      if (t !== "") {
        c.text = t;
        out.push(c);
      }
    } else {
      out.push(c);
    }
  }
  node.children = out;
}

// --- stage 3: root defaulting (R10) -------------------------------------------

function defaultRootAttrs(root: DocNode): void {
  if (root.type !== "doclang") return;
  if (!root.attrs["xmlns"]) root.attrs["xmlns"] = DOCLANG_NS;
  if (!root.attrs["version"]) root.attrs["version"] = DOCLANG_VERSION;
}
