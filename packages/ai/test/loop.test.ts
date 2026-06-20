import { describe, it, expect } from "vitest";
import { createEngine, TEXT, type DocNode } from "@vellix/core";
import { proposeEdit, AIError, type AIProvider, type ProposeRequest, type ProposedEdit } from "@vellix/ai";
import { buildUserPrompt, plainTree, OPERATION_TOOL } from "@vellix/ai";

const DOC = '<doclang xmlns="https://www.doclang.ai/ns/v0"><heading level="1">Hello</heading><text>world</text></doclang>';

function firstText(node: DocNode, want: string): DocNode {
  const stack = [node];
  while (stack.length) {
    const n = stack.pop()!;
    if (n.type === TEXT && n.text === want) return n;
    if (n.children) stack.push(...n.children);
  }
  throw new Error(`no #text ${want}`);
}

class MockProvider implements AIProvider {
  calls: ProposeRequest[] = [];
  constructor(private readonly responder: (req: ProposeRequest, n: number) => ProposedEdit) {}
  async propose(req: ProposeRequest): Promise<ProposedEdit> {
    this.calls.push(req);
    return this.responder(req, this.calls.length);
  }
}

describe("proposeEdit validate/repair loop", () => {
  it("returns a valid batch (origin ai) on first try", async () => {
    const engine = createEngine(DOC);
    const target = firstText(engine.tree(), "world").id;
    const provider = new MockProvider(() => ({ ops: [{ kind: "updateText", nodeId: target, text: "earth" }] }));

    const { batch, attempts } = await proposeEdit(engine, "rename world to earth", provider);
    expect(attempts).toBe(1);
    expect(batch.origin).toBe("ai");
    engine.apply(batch);
    expect(engine.serialize()).toContain("<text>earth</text>");
  });

  it("repairs after an invalid proposal, feeding issues back", async () => {
    const engine = createEngine(DOC);
    const target = firstText(engine.tree(), "world").id;
    const provider = new MockProvider((_req, n) =>
      n === 1
        ? { ops: [{ kind: "updateText", nodeId: "does-not-exist", text: "x" }] }
        : { ops: [{ kind: "updateText", nodeId: target, text: "earth" }] },
    );

    const { attempts } = await proposeEdit(engine, "fix it", provider);
    expect(attempts).toBe(2);
    // second call received repair feedback derived from the first failure
    expect(provider.calls[1]!.repair).toBeDefined();
    expect(provider.calls[1]!.repair!.issues.some((i) => i.severity === "error")).toBe(true);
  });

  it("throws AIError after exhausting attempts", async () => {
    const engine = createEngine(DOC);
    const provider = new MockProvider(() => ({ ops: [{ kind: "deleteNode", nodeId: "nope" }] }));
    await expect(proposeEdit(engine, "x", provider, { maxAttempts: 2 })).rejects.toBeInstanceOf(AIError);
    expect(provider.calls.length).toBe(2);
  });

  it("never mutates the engine while proposing (only the caller applies)", async () => {
    const engine = createEngine(DOC);
    const before = engine.serialize();
    const target = firstText(engine.tree(), "world").id;
    const provider = new MockProvider(() => ({ ops: [{ kind: "updateText", nodeId: target, text: "earth" }] }));
    await proposeEdit(engine, "x", provider);
    expect(engine.serialize()).toBe(before);
  });
});

describe("anthropic prompt building", () => {
  it("plainTree carries ids and text for addressing", () => {
    const engine = createEngine(DOC);
    const plain = plainTree(engine.tree());
    expect(plain.type).toBe("doclang");
    expect(plain.id).toMatch(/^_vlx/);
    expect(JSON.stringify(plain)).toContain('"text":"Hello"');
  });

  it("buildUserPrompt includes the instruction, document, and repair issues", () => {
    const engine = createEngine(DOC);
    const prompt = buildUserPrompt({
      instruction: "do the thing",
      document: engine.tree(),
      repair: { attempted: { ops: [] }, issues: [{ code: "x", message: "boom", severity: "error" }] },
    });
    expect(prompt).toContain("do the thing");
    expect(prompt).toContain('"type":"heading"');
    expect(prompt).toContain("boom");
  });

  it("exposes a propose_operations tool with an ops schema", () => {
    expect(OPERATION_TOOL.name).toBe("propose_operations");
    expect(JSON.stringify(OPERATION_TOOL.input_schema)).toContain("updateText");
  });
});
