// Anthropic provider: turns an instruction + the id-annotated document into an
// OperationBatch via tool use. Bring-your-own-key (reads ANTHROPIC_API_KEY by
// default). The model returns operations through a forced tool call; the
// validate/repair loop guarantees correctness, so this adapter stays thin.

import Anthropic from "@anthropic-ai/sdk";
import type { DocNode } from "@vellix/core";
import { AIError } from "./loop.js";
import type { AIProvider, ProposeRequest, ProposedEdit } from "./provider.js";

export const DEFAULT_MODEL = "claude-opus-4-8";

export interface AnthropicProviderOptions {
  apiKey?: string;
  model?: string;
  maxTokens?: number;
  client?: Anthropic;
}

interface PlainNode {
  id: string;
  type: string;
  attrs: Record<string, string>;
  text?: string;
  children?: PlainNode[];
}

/** Project the tree to plain JSON with ids, so the model can address nodes. */
export function plainTree(node: DocNode): PlainNode {
  const out: PlainNode = { id: node.id, type: node.type, attrs: node.attrs };
  if (node.text !== undefined) out.text = node.text;
  if (node.children !== undefined) out.children = node.children.map(plainTree);
  return out;
}

export function buildSystemPrompt(): string {
  return [
    "You edit DocLang documents by proposing operations on a node tree.",
    "You are given the document as JSON; every node has a stable `id`.",
    "Return ONLY a tool call to `propose_operations`. Operations:",
    "- updateText{nodeId,text}: change a #text run's text (nodeId must be a #text node).",
    "- setAttr{nodeId,key,value}: set an element attribute; value null removes it.",
    "- deleteNode{nodeId}: remove a node and its subtree.",
    "- insertNode{parentId,index,node}: insert a new node at index under parentId.",
    "Make the smallest set of operations that satisfies the instruction. Never",
    "invent ids — only use ids present in the document. New nodes you insert may",
    "omit ids.",
  ].join("\n");
}

export function buildUserPrompt(request: ProposeRequest): string {
  const parts = [
    `Instruction: ${request.instruction}`,
    "",
    "Document (JSON):",
    JSON.stringify(plainTree(request.document)),
  ];
  if (request.repair !== undefined) {
    parts.push(
      "",
      "Your previous proposal was invalid. Fix these issues:",
      JSON.stringify(request.repair.issues),
      "Previous attempt:",
      JSON.stringify(request.repair.attempted),
    );
  }
  return parts.join("\n");
}

const NODE_SCHEMA = {
  type: "object",
  required: ["type"],
  properties: {
    type: { type: "string" },
    attrs: { type: "object", additionalProperties: { type: "string" } },
    text: { type: "string" },
    children: { type: "array", items: { $ref: "#/$defs/node" } },
  },
} as const;

export const OPERATION_TOOL: Anthropic.Tool = {
  name: "propose_operations",
  description: "Propose a batch of DocLang operations to satisfy the instruction.",
  input_schema: {
    type: "object",
    required: ["ops"],
    properties: {
      label: { type: "string" },
      ops: {
        type: "array",
        items: {
          oneOf: [
            {
              type: "object",
              required: ["kind", "nodeId", "text"],
              properties: {
                kind: { const: "updateText" },
                nodeId: { type: "string" },
                text: { type: "string" },
              },
            },
            {
              type: "object",
              required: ["kind", "nodeId", "key", "value"],
              properties: {
                kind: { const: "setAttr" },
                nodeId: { type: "string" },
                key: { type: "string" },
                value: { type: ["string", "null"] },
              },
            },
            {
              type: "object",
              required: ["kind", "nodeId"],
              properties: { kind: { const: "deleteNode" }, nodeId: { type: "string" } },
            },
            {
              type: "object",
              required: ["kind", "parentId", "index", "node"],
              properties: {
                kind: { const: "insertNode" },
                parentId: { type: "string" },
                index: { type: "integer" },
                node: { $ref: "#/$defs/node" },
              },
            },
          ],
        },
      },
    },
    $defs: { node: NODE_SCHEMA },
  } as unknown as Anthropic.Tool.InputSchema,
};

export class AnthropicProvider implements AIProvider {
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(options: AnthropicProviderOptions = {}) {
    this.client =
      options.client ??
      new Anthropic(options.apiKey !== undefined ? { apiKey: options.apiKey } : {});
    this.model = options.model ?? DEFAULT_MODEL;
    this.maxTokens = options.maxTokens ?? 8192;
  }

  async propose(request: ProposeRequest): Promise<ProposedEdit> {
    const message = await this.client.messages.create({
      model: this.model,
      max_tokens: this.maxTokens,
      system: buildSystemPrompt(),
      tools: [OPERATION_TOOL],
      tool_choice: { type: "tool", name: "propose_operations" },
      messages: [{ role: "user", content: buildUserPrompt(request) }],
    });

    const block = message.content.find((b) => b.type === "tool_use");
    if (block === undefined || block.type !== "tool_use") {
      throw new AIError("model did not return a tool call");
    }
    const input = block.input as { ops?: ProposedEdit["ops"]; label?: unknown };
    return typeof input.label === "string"
      ? { ops: input.ops ?? [], label: input.label }
      : { ops: input.ops ?? [] };
  }
}
