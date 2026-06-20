// Validation seam. The engine's edit path is synchronous and depends only on the
// `Validator` interface + these result types — never on a concrete validator — so
// the deferred async (WASM XSD + Schematron) validator plugs in without touching
// any caller.

import type { DocTree, NodeId } from "../model/node.js";

export interface ValidationIssue {
  code: string;
  message: string;
  severity: "error" | "warning";
  nodeId?: NodeId;
}

export interface ValidationResult {
  ok: boolean; // true when there are no `error`-severity issues
  issues: ValidationIssue[];
}

/** Synchronous structural validation — ships now, runs on the hot edit path. */
export interface Validator {
  validateTree(tree: DocTree): ValidationResult;
}

/** Deferred: full XSD + Schematron via WASM. Async by nature; used out-of-band. */
export interface AsyncValidator {
  validate(tree: DocTree): Promise<ValidationResult>;
}

export function hasError(result: ValidationResult): boolean {
  return result.issues.some((i) => i.severity === "error");
}

export function makeResult(issues: ValidationIssue[]): ValidationResult {
  return { ok: !issues.some((i) => i.severity === "error"), issues };
}

/** Default no-op validator (used until a real validator is supplied). */
export class NoopValidator implements Validator {
  validateTree(): ValidationResult {
    return { ok: true, issues: [] };
  }
}
