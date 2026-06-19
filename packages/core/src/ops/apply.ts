// Apply a single operation, mutating the tree + index in place, and return its
// exact inverse computed against the live pre-state. Inverses are concrete (they
// capture removed subtrees, prior text, prior attribute values), which is what
// makes undo a faithful replay rather than a recomputation.

import { isElement, materialize, TEXT, type DocNode } from "../model/node.js";
import { OperationError } from "../errors.js";
import type { TreeIndex } from "../index-map.js";
import type { Operation } from "./types.js";

export function applyOp(index: TreeIndex, op: Operation): Operation {
  switch (op.kind) {
    case "insertNode":
      return applyInsert(index, op);
    case "deleteNode":
      return applyDelete(index, op);
    case "updateText":
      return applyUpdateText(index, op);
    case "setAttr":
      return applySetAttr(index, op);
  }
}

/**
 * Apply ops left-to-right, accumulating inverses. If any op throws, unwind the
 * applied ops in reverse so the tree is left byte-identical, then rethrow. On
 * success return the inverse batch (already ordered so applying it in order
 * undoes the whole batch).
 */
export function applyBatch(index: TreeIndex, ops: readonly Operation[]): Operation[] {
  const inverses: Operation[] = [];
  try {
    for (const op of ops) {
      inverses.push(applyOp(index, op));
    }
  } catch (err) {
    for (let i = inverses.length - 1; i >= 0; i--) {
      applyOp(index, inverses[i]!);
    }
    throw err;
  }
  inverses.reverse();
  return inverses;
}

function applyInsert(index: TreeIndex, op: Extract<Operation, { kind: "insertNode" }>): Operation {
  const parentEntry = index.get(op.parentId);
  if (parentEntry === undefined) {
    throw new OperationError(`insertNode: parent ${op.parentId} not found`);
  }
  const parent = parentEntry.node;
  if (parent.children === undefined) parent.children = [];
  const children = parent.children;
  if (op.index < 0 || op.index > children.length) {
    throw new OperationError(
      `insertNode: index ${op.index} out of range [0..${children.length}]`,
    );
  }
  const inserted = materialize(op.node);
  children.splice(op.index, 0, inserted);
  index.add(inserted, parent);
  return { kind: "deleteNode", nodeId: inserted.id };
}

function applyDelete(index: TreeIndex, op: Extract<Operation, { kind: "deleteNode" }>): Operation {
  const entry = index.get(op.nodeId);
  if (entry === undefined) {
    throw new OperationError(`deleteNode: ${op.nodeId} not found`);
  }
  if (entry.parent === null) {
    throw new OperationError("deleteNode: cannot delete the document root");
  }
  const parent = entry.parent;
  const children = parent.children!;
  const pos = children.indexOf(entry.node);
  if (pos < 0) {
    throw new OperationError(`deleteNode: ${op.nodeId} is not a child of its indexed parent`);
  }
  children.splice(pos, 1);
  index.remove(entry.node);
  // Inverse re-inserts the exact removed subtree (ids preserved) at its old slot.
  return { kind: "insertNode", parentId: parent.id, index: pos, node: entry.node };
}

function applyUpdateText(
  index: TreeIndex,
  op: Extract<Operation, { kind: "updateText" }>,
): Operation {
  const entry = index.get(op.nodeId);
  if (entry === undefined) {
    throw new OperationError(`updateText: ${op.nodeId} not found`);
  }
  const node = entry.node;
  if (node.type !== TEXT) {
    throw new OperationError(`updateText: ${op.nodeId} is not a #text node`);
  }
  const old = node.text ?? "";
  node.text = op.text;
  return { kind: "updateText", nodeId: op.nodeId, text: old };
}

function applySetAttr(index: TreeIndex, op: Extract<Operation, { kind: "setAttr" }>): Operation {
  const entry = index.get(op.nodeId);
  if (entry === undefined) {
    throw new OperationError(`setAttr: ${op.nodeId} not found`);
  }
  const node: DocNode = entry.node;
  if (!isElement(node)) {
    throw new OperationError(`setAttr: ${op.nodeId} is not an element`);
  }
  const had = Object.prototype.hasOwnProperty.call(node.attrs, op.key);
  const old: string | null = had ? node.attrs[op.key]! : null;
  if (op.value === null) {
    delete node.attrs[op.key];
  } else {
    node.attrs[op.key] = op.value;
  }
  return { kind: "setAttr", nodeId: op.nodeId, key: op.key, value: old };
}
