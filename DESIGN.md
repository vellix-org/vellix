# Vellix — Design

> **Status: pre-alpha design target.** This document defines the contracts the implementation must honor. Where the DocLang spec is still unsettled, that's called out under *Open questions* rather than guessed at.

The whole project rests on one decision and two contracts. Get those right and the rest is mechanical; get them wrong and you rebuild the thing this project exists to avoid.

## 1. The core decision: model-first, not text-first

There is **one** source of truth: a canonical in-memory DocLang tree. Every change — a human gesture, an AI call, an import — is an **operation** applied to that tree. Everything the user sees (the rendered editor, an optional source view, any export) is a **projection** of the tree. Projections never hold their own divergent copy of the document.

In backend terms: a single domain aggregate, a write-ahead log of typed mutations, and read models derived from it. Not two services with a sync job.

**The anti-pattern, stated explicitly.** Do *not* adopt a general rich-text engine (Tiptap, Slate, Lexical, ProseMirror) with its own document model and then write a bidirectional adapter to and from DocLang. That adapter is the "messy middle layer" — lossy, fragile, and the source of every sync bug. If we reuse an engine's machinery (e.g. ProseMirror's selection/transaction primitives), its schema must mirror DocLang **1:1** so that parse/serialize are structural conversions, not semantic translation. Default plan: a bespoke tree plus the operation algebra below, borrowing only low-level editing primitives (selection, IME, contenteditable handling) where reinventing them is wasteful.

## 2. Data model

```ts
type NodeId = string;

interface DocNode {
  id: NodeId;                       // stable for the session; addresses ops + diffs
  type: string;                     // DocLang element / semantic role
  attrs: Record<string, unknown>;   // role, geometry (bbox), governance metadata, etc.
  children?: DocNode[];
  text?: string;                    // text-bearing leaves only
}

type DocTree = DocNode;             // the document root
```

**Serialization is a hard contract, not a convenience:**

```ts
function parse(xml: string): DocTree;
function serialize(tree: DocTree): string;   // MUST emit DocLang canonical form
```

Invariants:
- `serialize(parse(x)) === canonicalize(x)` — round-trip is byte-stable.
- `parse(serialize(t))` is structurally equal to `t`.

Canonical output is what makes Vellix repo-native: identical content always produces identical bytes, so `git diff` shows only real changes. The editor must never emit non-canonical DocLang, even transiently on disk.

## 3. Contract A — the operation algebra

An `Operation` is a typed, **reversible** mutation of the tree. This is the spine of the whole system.

```ts
type Operation =
  | { kind: "insertNode"; parentId: NodeId; index: number; node: DocNode }
  | { kind: "deleteNode"; nodeId: NodeId }
  | { kind: "updateText"; nodeId: NodeId; text: string }
  | { kind: "setAttr";    nodeId: NodeId; key: string; value: unknown } // role changes, metadata
  | { kind: "move";       nodeId: NodeId; newParentId: NodeId; index: number }
  | { kind: "wrap";       nodeIds: NodeId[]; wrapperType: string }
  | { kind: "unwrap";     nodeId: NodeId }
  | { kind: "table";      op: TableOp };  // OTSL-aware: setCell, insert/deleteRow|Col, merge/split

// A batch is the atomic unit. One batch = one undo step = one validation pass.
interface OperationBatch {
  ops: Operation[];
  origin: "human" | "ai" | "import";
  label?: string;                   // e.g. "promote to heading", "AI: tighten intro"
}

interface Engine {
  tree(): DocTree;
  apply(batch: OperationBatch): void;            // mutate + push to history
  invert(batch: OperationBatch): OperationBatch; // for undo
  validate(batch: OperationBatch): ValidationResult;
  undo(): void;
  redo(): void;
  serialize(): string;                           // canonical DocLang
}
```

**Three producers, one algebra:**
- A human gesture compiles to a batch.
- An AI / MCP tool call constructs a batch.
- An import builds the initial tree as a batch.

Everything good falls out of this single mechanism:
- **Undo/redo across human *and* AI edits** — invert any batch regardless of origin.
- **Change attribution** — `origin` lets the UI highlight AI edits and offer accept/reject.
- **Validation gate** — `validate` runs before commit; nothing illegal lands in the tree.
- **Collaboration later** — operations are rebaseable, so OT/CRDT sync is an extension, not a rewrite.

The bar for any new capability: *it must express itself as operations.* If it can't, it doesn't belong in core.

## 4. Contract B — render / theme

```ts
function render(tree: DocTree, theme: ResolvedTheme): View;   // pure: same inputs → same view
```

`View` is DOM/HTML inside the editor. Export reuses the **same** `ResolvedTheme` to produce other targets. That shared input is what keeps WYSIWYG honest.

A **theme** is a package mapping DocLang element types to presentation:

```ts
interface Theme {
  name: string;
  version: string;
  tokens: TokenSet;                          // type scale, color, spacing, fonts
  rules: Record<string /* DocLang type */, Renderer>;  // heading, paragraph, list, table(OTSL), figure, code…
  page?: PageRules;                          // margins, headers/footers — for paginated targets
}
```

Resolution has three modes on an evolution path:
- **bundled** — theme folder sits beside the document (v0.1 default).
- **referenced** — document records `theme: name@version`; resolved from a local dir or a registry.
- **inlined** — at export, the resolved theme is baked into the output for a portable single artifact.

```ts
function resolveTheme(refOrPath: string): ResolvedTheme;
```

**Invariant:** the editor renderer and every export renderer consume the same `ResolvedTheme`. Fidelity: HTML and PDF are faithful (same styling model); `.docx` is approximate (Word's style model isn't CSS) — "close," not pixel-identical, and that's an accepted limitation, not a bug to chase.

## 5. AI integration

The AI operates **only** on the content tree, via operations — never on presentation. That single rule is what keeps it surgical and theme-independent.

Pipeline:
1. NL instruction + serialized tree (or a targeted subtree) → model.
2. Model returns a proposed `OperationBatch` (`origin: "ai"`).
3. `validate` against the DocLang schema.
4. Invalid → repair loop: feed the validation errors back to the model, retry.
5. Apply on a branch; surface for human accept/reject.

The **MCP server** exposes tools that map to operation families (`update_text`, `set_role`, `insert_section`, `edit_table`, …) so external agents (Claude, Cursor, Claude Code) drive the *same* engine the human UI drives — no second code path.

```ts
interface AIProvider {                         // Anthropic | OpenAI | local (OpenAI-compatible)
  propose(instruction: string, context: DocTree | Subtree): Promise<OperationBatch>;
}
```

Because DocLang maps cleanly to tokens, the model can stream operations / a partial tree and the editor can render incrementally.

## 6. Import / export

```ts
function importMarkdown(md: string): OperationBatch;          // builds the tree; more formats later
function exportDoc(tree: DocTree, theme: ResolvedTheme,
                   target: "html" | "pdf" | "docx" | "md"): Uint8Array;
```

HTML/PDF via theme (faithful), docx via theme (approximate), md is a lossy down-conversion. New import formats share the same shape: produce a tree / a batch.

## 7. Module boundaries

The editing intelligence is **not** the UI. Keep them in separate packages so CLI, web, desktop, and agents reuse one brain.

- `@vellix/core` — `DocNode`/`DocTree`, parse/serialize (canonical), the operation algebra + `Engine`, validation. No DOM, no UI. Runs in Node, browser, CLI.
- `@vellix/render` — `render(tree, theme)`, theme types, `resolveTheme`.
- `@vellix/themes` — the default theme(s).
- `@vellix/editor` — the UI shell; emits operations, renders via `@vellix/render`.
- `@vellix/ai` — provider adapters, the validate/repair loop, the MCP server.
- `@vellix/io` — import/export adapters.
- `vellix` — the CLI people `npx` (`new` / `edit` / `import` / `export`); wires the above together.

Backend framing: `core` is the domain/service layer; `editor` is one client of it.

## 8. Decisions & rationale (the "don'ts")

- **No generic rich-text model + DocLang adapter.** That's the messy middle layer; the operation algebra exists to make it unnecessary.
- **Canonical serialization is mandatory.** Repo-native is a serialization-discipline requirement, not a vibe.
- **Content and presentation stay strictly separated.** Lean source, clean diffs, surgical AI.
- **DocLang is the only on-disk source of truth.** Everything else is import/export. No second persisted representation.

## 9. Open questions

- **Node identity.** Does DocLang provide stable IDs we can round-trip, or do we assign IDs and persist them in an attribute? Operations and change-tracking depend on stable identity, so this is load-bearing.
- **Validation in JS.** The reference validator is Python (XSD + Schematron). Options: (a) pure-JS — `xmllint-wasm` for XSD plus Schematron compiled to XSLT and run through SaxonJS, keeping `npm i` clean; (b) optional shell-out to the Python `doclang` CLI when present, with WASM as fallback. Leaning (a) for the effortless-install goal. **Needs a spike.**
- **Geometry.** DocLang carries bounding boxes from parsed documents. Expose geometry editing (the QA-of-parsed-docs use case) or treat geometry as parser-owned and irrelevant to authoring? v0.1: ignore; revisit later.
- **Editor substrate.** Bespoke tree editor vs. ProseMirror-with-a-DocLang-schema. Decide after a selection/IME spike — the operation algebra is engine-agnostic either way.
- **Spec churn.** DocLang is v0.x. Pin a spec version, drive validation and which elements the UI exposes off the schema as *data*, and gate spec bumps behind a version flag.

## 10. v0.1 cut — what proves the bet

- **`@vellix/core`** — `DocNode`, parse/serialize (canonical), operations `{insertNode, deleteNode, updateText, setAttr}`, `Engine` with undo/redo, schema validation (acceptable to shell out to the Python `doclang` CLI initially, behind a flag, while the WASM path is spiked).
- **`@vellix/render` + a default theme** — headings, paragraphs, lists, links, basic tables.
- **`@vellix/editor`** — rendered editing for those types, emitting operations.
- **`@vellix/io`** — markdown import.
- **`@vellix/ai`** — one provider, the validate/repair loop, surgical edits (no MCP yet).
- **`vellix` CLI** — `new`, `edit`, `import`.

If that loop feels good — open a doc, edit a heading by hand, ask the AI to restructure a section, watch both land as clean diffs in the same file — the bet is proven and everything else is expansion.
