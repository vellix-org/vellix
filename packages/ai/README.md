# @vellix/ai

AI integration for Vellix: a provider seam and the **validate/repair loop** that
turns a natural-language instruction into a validated `OperationBatch`.

```ts
import { createEngine } from "@vellix/core";
import { proposeEdit, AnthropicProvider } from "@vellix/ai";

const engine = createEngine(xml);
const provider = new AnthropicProvider();      // bring-your-own-key (ANTHROPIC_API_KEY)

const { batch } = await proposeEdit(engine, "tighten the introduction", provider);
engine.apply(batch);                           // surface for accept/reject, then apply
```

- **The AI edits only the content tree, via operations** — never presentation.
- The model is given the **id-annotated tree** (ids are session-local, never
  persisted) so it can address nodes precisely.
- Every proposal is validated against the engine on a clone; on failure the
  validation issues are fed back and the provider retries (bounded). A provider
  returning nonsense is caught, never applied.
- `AnthropicProvider` uses the official SDK with tool use, default model
  `claude-opus-4-8`. The seam (`AIProvider`) accepts any provider; the loop is
  provider-agnostic and fully tested with a mock.

Out of scope for v0.1: the MCP server, streaming, multi-provider adapters.

Status: pre-alpha, v0.1. License: Apache-2.0.
