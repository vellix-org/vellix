// The operation algebra — the spine of the system. Every change (human, AI,
// import) is an OperationBatch applied to the one tree.

import type { DocNode, NodeId } from "../model/node.js";

export type Operation =
  | { kind: "insertNode"; parentId: NodeId; index: number; node: DocNode }
  | { kind: "deleteNode"; nodeId: NodeId }
  | { kind: "updateText"; nodeId: NodeId; text: string }
  | { kind: "setAttr"; nodeId: NodeId; key: string; value: string | null }; // null = remove

export type Origin = "human" | "ai" | "import";

/** A batch is the atomic unit: one undo step, one validation pass. */
export interface OperationBatch {
  ops: Operation[];
  origin: Origin;
  label?: string;
}
