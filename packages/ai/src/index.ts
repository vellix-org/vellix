// @vellix/ai — public surface.

export {
  type AIProvider,
  type ProposeRequest,
  type ProposedEdit,
  type RepairFeedback,
} from "./provider.js";

export {
  proposeEdit,
  AIError,
  type ProposeEditOptions,
  type ProposeEditResult,
} from "./loop.js";

export {
  AnthropicProvider,
  type AnthropicProviderOptions,
  DEFAULT_MODEL,
  OPERATION_TOOL,
  buildSystemPrompt,
  buildUserPrompt,
  plainTree,
} from "./anthropic.js";
