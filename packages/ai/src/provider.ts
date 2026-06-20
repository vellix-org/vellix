// The provider seam. An AIProvider turns a natural-language instruction + the
// current document into a proposed edit (operations). The validate/repair loop
// (loop.ts) drives it; providers never touch the engine directly.
//
// The model addresses nodes by id, so it is given the id-annotated tree (ids are
// session-local and never persisted). Every proposed op is validated against the
// engine before it can land, so a provider returning nonsense is caught, not applied.

import type { DocTree, Operation, ValidationIssue } from "@vellix/core";

export interface ProposedEdit {
  ops: Operation[];
  label?: string;
}

export interface RepairFeedback {
  /** The prior proposal that failed validation. */
  attempted: ProposedEdit;
  /** Why it failed — fed back to the model to repair. */
  issues: ValidationIssue[];
}

export interface ProposeRequest {
  instruction: string;
  /** Addressable document: every node carries its (session-local) id. */
  document: DocTree;
  /** Present on retries: the previous failed attempt and its validation issues. */
  repair?: RepairFeedback;
}

export interface AIProvider {
  propose(request: ProposeRequest): Promise<ProposedEdit>;
}
