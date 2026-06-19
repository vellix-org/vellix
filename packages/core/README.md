# @vellix/core

The Vellix engine: one canonical in-memory DocLang tree, an operation algebra, and
an undo/redo Engine. No DOM, no UI, no AI — pure library, runs in Node and the
browser. This is the spine every other Vellix package builds on.

> Grounded in the real [DocLang](https://www.doclang.ai/) v0.6 spec
> ([doclang-project/doclang](https://github.com/doclang-project/doclang)).

## Install

```bash
npm install @vellix/core
```

One runtime dependency ([`saxes`](https://github.com/lddubeau/saxes)). No Python,
no native modules, no WASM.

## The model

A document is a single `DocNode` tree. Every node carries a **session-local `id`**
that is minted at parse and **never serialized** — DocLang identity is positional
(the spec has no `id`/`xml:id`), so ids exist only to address operations within a
live session.

```ts
interface DocNode {
  readonly id: NodeId;            // session-local; never serialized
  type: string;                   // DocLang element name, or #text / #comment / #pi
  attrs: Record<string, string>;  // real XML attributes only
  children?: DocNode[];
  text?: string;                  // #text / #comment / #pi only
}
```

Mixed content (e.g. `<text>a <bold>b</bold> c</text>`) is modeled with addressable
`#text` run nodes interleaved with inline-element nodes, so the AI can edit inline
content surgically and round-trips stay lossless.

## parse / serialize / canonicalize

```ts
import { parse, serialize, canonicalize } from "@vellix/core";

const tree = parse(xml);          // fully normalized DocTree (ids minted)
const out  = serialize(tree);     // canonical DocLang XML
const x2   = canonicalize(xml);   // = serialize(parse(xml))
```

`parse` normalizes whitespace per content model, decodes entities/CDATA, drops the
XML declaration, and defaults the root namespace/version. `serialize` emits a
**documented canonical form** (stable attribute order, self-closed empties, block
pretty-printing, inline collapse, virtual-text trimming, `<content>` verbatim,
element-head re-ordering). Together they guarantee:

- `canonicalize(canonicalize(x)) === canonicalize(x)` — idempotent
- `parse(serialize(t))` equals `t` modulo ids
- unknown elements round-trip **losslessly** (parse/serialize never corrupt a
  document they do not fully model)

Canonical output is what makes Vellix repo-native: identical content always
produces identical bytes, so `git diff` shows only real changes.

## Operations + Engine

Every change — human, AI, or import — is an `OperationBatch` applied to the one
tree. A batch is atomic: it validates, mutates, and on any failure rolls back to a
byte-identical tree.

```ts
import { createEngine } from "@vellix/core";

const engine = createEngine(xml);          // validateOnApply defaults on

engine.apply({
  ops: [{ kind: "updateText", nodeId, text: "tighter intro" }],
  origin: "ai",                            // "human" | "ai" | "import"
  label: "AI: tighten intro",
});

engine.undo();        // restores the previous tree exactly
engine.redo();
engine.serialize();   // canonical DocLang
```

v0.1 operations: `insertNode`, `deleteNode`, `updateText`, `setAttr`. Each is
reversible; undo replays the inverse captured at apply time, so it is a faithful
replay rather than a recomputation. `engine.invert(batch)` dry-runs the inverse
against the current tree (for the AI repair loop); `engine.validate(batch)`
pre-flights without mutating.

## Validation

`StructuralValidator` (pure JS) runs on the synchronous edit path: element-head
ordering and cardinality (`location` 0-or-4, `xref` ⊕ `href`), the OTSL rectangular
rule, required/typed attributes, `heading@level`, and the pinned namespace/version.
Full XSD + Schematron validation is a deferred async (WASM) path that plugs into
the same `Validator` seam without touching callers.

## Status

Pre-alpha. v0.1 core slice. License: Apache-2.0.
