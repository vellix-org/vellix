// The Engine: the one client-facing surface for mutating a DocLang tree. Holds
// the tree, the id index, and undo/redo history. Every mutation is a batch; a
// batch is atomic (validate → mutate → on error rollback + throw).

import { parse } from "../parse/build-tree.js";
import { serialize } from "../serialize/canonical.js";
import { ValidationFailedError } from "../errors.js";
import { IndexMap } from "../index-map.js";
import { cloneSubtree, type DocNode, type DocTree, type NodeId } from "../model/node.js";
import { applyBatch } from "../ops/apply.js";
import { invertBatch } from "../ops/invert.js";
import type { Operation, OperationBatch, Origin } from "../ops/types.js";
import { hasError, type ValidationResult, type Validator } from "../validate/validator.js";
import { StructuralValidator } from "../validate/structural.js";

export interface Engine {
  tree(): DocTree;
  getNode(id: NodeId): DocNode | undefined;
  apply(batch: OperationBatch): void;
  invert(batch: OperationBatch): OperationBatch;
  validate(batch: OperationBatch): ValidationResult;
  validateTree(): ValidationResult;
  undo(): boolean;
  redo(): boolean;
  serialize(): string;
}

export interface EngineOptions {
  validator?: Validator;
  validateOnApply?: boolean;
}

function historyBatch(ops: Operation[], origin: Origin): OperationBatch {
  return { ops, origin };
}

export class VellixEngine implements Engine {
  private readonly root: DocTree;
  private readonly index: IndexMap;
  private readonly validator: Validator;
  private readonly validateOnApply: boolean;
  private readonly undoStack: OperationBatch[] = [];
  private readonly redoStack: OperationBatch[] = [];

  constructor(root: DocTree, opts: EngineOptions = {}) {
    this.root = root;
    this.index = new IndexMap(root);
    this.validator = opts.validator ?? new StructuralValidator();
    this.validateOnApply = opts.validateOnApply ?? true;
  }

  tree(): DocTree {
    return this.root;
  }

  getNode(id: NodeId): DocNode | undefined {
    return this.index.get(id)?.node;
  }

  serialize(): string {
    return serialize(this.root);
  }

  validateTree(): ValidationResult {
    return this.validator.validateTree(this.root);
  }

  /** Non-mutating pre-flight: dry-run on a clone, then structural-validate it. */
  validate(batch: OperationBatch): ValidationResult {
    const clone = cloneSubtree(this.root);
    const index = new IndexMap(clone);
    try {
      applyBatch(index, batch.ops);
    } catch (err) {
      return {
        ok: false,
        issues: [
          { code: "op_error", message: (err as Error).message, severity: "error" },
        ],
      };
    }
    return this.validator.validateTree(clone);
  }

  invert(batch: OperationBatch): OperationBatch {
    return invertBatch(this.root, batch);
  }

  apply(batch: OperationBatch): void {
    // applyBatch leaves the tree byte-identical if any op throws.
    const inverse = applyBatch(this.index, batch.ops);

    if (this.validateOnApply) {
      const result = this.validator.validateTree(this.root);
      if (hasError(result)) {
        applyBatch(this.index, inverse); // roll the whole batch back
        throw new ValidationFailedError(formatIssues(result));
      }
    }

    this.undoStack.push(historyBatch(inverse, batch.origin));
    this.redoStack.length = 0;
  }

  undo(): boolean {
    const inverse = this.undoStack.pop();
    if (inverse === undefined) return false;
    const redo = applyBatch(this.index, inverse.ops);
    this.redoStack.push(historyBatch(redo, inverse.origin));
    return true;
  }

  redo(): boolean {
    const forward = this.redoStack.pop();
    if (forward === undefined) return false;
    const inverse = applyBatch(this.index, forward.ops);
    this.undoStack.push(historyBatch(inverse, forward.origin));
    return true;
  }
}

function formatIssues(result: ValidationResult): string {
  const errs = result.issues.filter((i) => i.severity === "error");
  return `validation failed: ${errs.map((e) => `${e.code}: ${e.message}`).join("; ")}`;
}

export function createEngine(src: DocTree | string, opts?: EngineOptions): VellixEngine {
  const root = typeof src === "string" ? parse(src) : src;
  return new VellixEngine(root, opts);
}
