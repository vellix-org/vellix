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

/** All nodes in document order (root first). */
export function walk(node: DocNode, acc: DocNode[] = []): DocNode[] {
  acc.push(node);
  if (node.children !== undefined) for (const c of node.children) walk(c, acc);
  return acc;
}

export function findFirst(
  node: DocNode,
  pred: (n: DocNode) => boolean,
): DocNode | undefined {
  return walk(node).find(pred);
}
