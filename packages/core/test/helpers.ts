import type { DocNode } from "../src/model/node.js";

export interface BareNode {
  type: string;
  attrs: Record<string, string>;
  children?: BareNode[];
  text?: string;
}

/** Structural projection of a tree with ids removed, for modulo-ids comparison. */
export function stripIds(node: DocNode): BareNode {
  const out: BareNode = { type: node.type, attrs: { ...node.attrs } };
  if (node.children !== undefined) out.children = node.children.map(stripIds);
  if (node.text !== undefined) out.text = node.text;
  return out;
}

/** Collect every id present in a tree. */
export function collectIds(node: DocNode, acc: string[] = []): string[] {
  acc.push(node.id);
  if (node.children !== undefined) for (const c of node.children) collectIds(c, acc);
  return acc;
}
