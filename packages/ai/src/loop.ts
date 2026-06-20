// proposeEdit — the validate/repair loop. The provider proposes operations; the
// engine validates them (non-mutating, on a clone); on failure the validation
// issues are fed back to the provider and it tries again, up to maxAttempts. The
// validated batch (origin "ai") is returned for the caller to apply — surfacing
// it for human accept/reject keeps AI edits surgical and reviewable.

import { type Engine, type OperationBatch, type ValidationIssue } from "@vellix/core";
import type { AIProvider, ProposeRequest, RepairFeedback } from "./provider.js";

export class AIError extends Error {
  readonly issues: ValidationIssue[];
  constructor(message: string, issues: ValidationIssue[] = []) {
    super(message);
    this.name = "AIError";
    this.issues = issues;
  }
}

export interface ProposeEditOptions {
  maxAttempts?: number;
}

export interface ProposeEditResult {
  batch: OperationBatch;
  attempts: number;
}

export async function proposeEdit(
  engine: Engine,
  instruction: string,
  provider: AIProvider,
  options: ProposeEditOptions = {},
): Promise<ProposeEditResult> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  let repair: RepairFeedback | undefined;
  let lastIssues: ValidationIssue[] = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const request: ProposeRequest =
      repair === undefined
        ? { instruction, document: engine.tree() }
        : { instruction, document: engine.tree(), repair };

    const proposed = await provider.propose(request);
    const batch: OperationBatch =
      proposed.label === undefined
        ? { ops: proposed.ops, origin: "ai" }
        : { ops: proposed.ops, origin: "ai", label: proposed.label };

    const result = engine.validate(batch);
    if (result.ok) return { batch, attempts: attempt };

    lastIssues = result.issues;
    repair = { attempted: proposed, issues: result.issues };
  }

  throw new AIError(
    `AI could not produce a valid edit after ${maxAttempts} attempt(s)`,
    lastIssues,
  );
}
