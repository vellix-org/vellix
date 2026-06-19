// The Vellix in-memory DocLang tree.
//
// One source of truth: a single DocNode tree. Every node carries a session-local
// `id` that is minted at parse time and is NEVER serialized — DocLang identity is
// positional (the spec has no id/xml:id), so ids exist only to address operations
// and diffs within a live session.

export type NodeId = string;

// How an element's character content and child whitespace are treated.
//  - block    : children are elements; inter-child whitespace is insignificant (pretty-print)
//  - inline    : mixed text + inline elements; collapse internal whitespace, trim outer edges
//  - virtual   : token/item streams with "virtual text" runs; trim+collapse each run, no injection
//  - preserve  : verbatim character data (xml:space="preserve", e.g. <content>)
//  - empty     : no content; always self-closed
export type ContentModel = "block" | "inline" | "virtual" | "preserve" | "empty";

// Reserved node types for non-element nodes. The leading "#" cannot collide with a
// DocLang element local-name, so these never clash with real elements.
export const TEXT = "#text";
export const COMMENT = "#comment";
export const PI = "#pi";

export interface DocNode {
  /** Session-local; minted at parse, never serialized. */
  readonly id: NodeId;
  /** A DocLang element local-name, or one of the reserved "#…" types. */
  type: string;
  /** Genuine XML attributes only (always strings). Empty for #text/#comment. */
  attrs: Record<string, string>;
  /** Document-ordered children. Present on elements, absent on leaves. */
  children?: DocNode[];
  /** Character payload for #text / #comment / #pi only. */
  text?: string;
}

export type DocTree = DocNode;

// ---------------------------------------------------------------------------
// id minting
// ---------------------------------------------------------------------------

// A distinctive prefix that will not appear inside real document text, so the
// "no id leaks into serialized output" guard cannot false-positive.
const ID_PREFIX = "_vlx";
let idCounter = 0;

export function mintId(): NodeId {
  return ID_PREFIX + idCounter++;
}

/** Test/util hook: reset the id counter for deterministic id sequences. */
export function resetIdCounter(): void {
  idCounter = 0;
}

// ---------------------------------------------------------------------------
// factories
// ---------------------------------------------------------------------------

export function makeElement(
  type: string,
  attrs: Record<string, string> = {},
  children: DocNode[] = [],
): DocNode {
  return { id: mintId(), type, attrs, children };
}

export function makeText(text: string): DocNode {
  return { id: mintId(), type: TEXT, attrs: {}, text };
}

export function makeComment(text: string): DocNode {
  return { id: mintId(), type: COMMENT, attrs: {}, text };
}

export function makePI(target: string, body: string): DocNode {
  return { id: mintId(), type: PI, attrs: { target }, text: body };
}

// ---------------------------------------------------------------------------
// predicates
// ---------------------------------------------------------------------------

export function isText(node: DocNode): boolean {
  return node.type === TEXT;
}

export function isComment(node: DocNode): boolean {
  return node.type === COMMENT;
}

/** An element is any node whose type is not a reserved "#…" type. */
export function isElement(node: DocNode): boolean {
  return node.type.charCodeAt(0) !== 35 /* '#' */;
}

export function isEmpty(node: DocNode): boolean {
  if (node.text !== undefined && node.text !== "") return false;
  const c = node.children;
  return c === undefined || c.length === 0;
}

// ---------------------------------------------------------------------------
// cloning
// ---------------------------------------------------------------------------

/** Deep clone, keeping the same ids (used for capturing detached subtrees). */
export function cloneSubtree(node: DocNode): DocNode {
  return cloneInternal(node, false);
}

/** Deep clone with freshly minted ids (used when inserting id-less nodes). */
export function cloneWithNewIds(node: DocNode): DocNode {
  return cloneInternal(node, true);
}

function cloneInternal(node: DocNode, remint: boolean): DocNode {
  const out: DocNode = {
    id: remint ? mintId() : node.id,
    type: node.type,
    attrs: { ...node.attrs },
  };
  if (node.children !== undefined) {
    out.children = node.children.map((c) => cloneInternal(c, remint));
  }
  if (node.text !== undefined) {
    out.text = node.text;
  }
  return out;
}

/**
 * Deep clone a subtree, keeping ids that are present and minting ids only where
 * absent. Used when inserting nodes: externally-built nodes (AI / import) arrive
 * id-less and get fresh ids; captured subtrees (from a delete) keep their ids so
 * undo/redo restores identical structure.
 */
export function materialize(node: DocNode): DocNode {
  const out: DocNode = {
    id: (node as { id?: NodeId }).id || mintId(),
    type: node.type,
    attrs: { ...node.attrs },
  };
  if (node.children !== undefined) out.children = node.children.map(materialize);
  if (node.text !== undefined) out.text = node.text;
  return out;
}

/**
 * Ensure every node in a subtree has an id, minting fresh ids where absent.
 * Externally-constructed batches (AI / import) may omit ids; this fills them in
 * without disturbing ids that are already present.
 */
export function ensureIds(node: DocNode): DocNode {
  // Externally-built nodes may omit `id` despite the type; read defensively.
  const existing = (node as { id?: NodeId }).id;
  const withId: DocNode = existing ? node : { ...node, id: mintId() };
  if (withId.children !== undefined) {
    withId.children = withId.children.map(ensureIds);
  }
  return withId;
}
