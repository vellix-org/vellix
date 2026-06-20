// id → node index, kept consistent with the tree by every structural operation.
// Lookups are O(1) by id; structural ops register/unregister whole subtrees so
// the index never drifts (undo/redo go through the same mutators).

import type { DocNode, DocTree, NodeId } from "./model/node.js";

export interface IndexEntry {
  node: DocNode;
  parent: DocNode | null;
}

export interface TreeIndex {
  get(id: NodeId): IndexEntry | undefined;
  /** Register the subtree rooted at `node` (children get `node` as parent). */
  add(node: DocNode, parent: DocNode): void;
  /** Unregister the subtree rooted at `node`. */
  remove(node: DocNode): void;
}

export class IndexMap implements TreeIndex {
  private readonly map = new Map<NodeId, IndexEntry>();

  constructor(root: DocTree) {
    this.register(root, null);
  }

  get(id: NodeId): IndexEntry | undefined {
    return this.map.get(id);
  }

  add(node: DocNode, parent: DocNode): void {
    this.register(node, parent);
  }

  remove(node: DocNode): void {
    this.unregister(node);
  }

  private register(node: DocNode, parent: DocNode | null): void {
    this.map.set(node.id, { node, parent });
    if (node.children !== undefined) {
      for (const child of node.children) this.register(child, node);
    }
  }

  private unregister(node: DocNode): void {
    this.map.delete(node.id);
    if (node.children !== undefined) {
      for (const child of node.children) this.unregister(child);
    }
  }
}
