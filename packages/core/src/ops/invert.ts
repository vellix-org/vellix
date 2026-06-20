// invertBatch(root, batch) — compute the inverse of a batch against the CURRENT
// tree without mutating it, by dry-running on a clone. This is a helper for the
// AI repair loop. It is NOT what undo uses: after intervening edits this can
// differ from the inverse captured when the batch was originally applied (and an
// inserted node's inverse references a clone-local id), so undo always replays
// the captured inverse instead.

import { cloneSubtree, type DocTree } from "../model/node.js";
import { IndexMap } from "../index-map.js";
import { applyBatch } from "./apply.js";
import type { OperationBatch } from "./types.js";

export function invertBatch(root: DocTree, batch: OperationBatch): OperationBatch {
  const clone = cloneSubtree(root);
  const index = new IndexMap(clone);
  const ops = applyBatch(index, batch.ops);
  return batch.label !== undefined
    ? { ops, origin: batch.origin, label: batch.label }
    : { ops, origin: batch.origin };
}
