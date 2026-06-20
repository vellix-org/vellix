# @vellix/io

Import/export adapters for Vellix. v0.1: **markdown → DocLang**.

```ts
import { createEngine } from "@vellix/core";
import { importMarkdownToTree, importMarkdownBatch } from "@vellix/io";

// New document from markdown
const engine = createEngine(importMarkdownToTree(md));

// Or import markdown INTO an existing document, as operations
engine.apply(importMarkdownBatch(md, engine.tree().id));
```

Maps headings, paragraphs, lists (incl. task lists → checkbox markers), links
(→ nested `<text>` with `href`), tables (→ OTSL), bold/italic/strikethrough,
inline + fenced code, and blockquotes. Output is ordinary DocLang that validates
and canonicalizes like any other. One runtime dep (`marked`); browser-safe.

> DocLang represents a hyperlink via an `href` element-head item, so an inline
> link becomes a nested `<text>` carrying the `href`. Ordered lists import as
> `class="ordered"` (visual numbering is a render concern).

Status: pre-alpha, v0.1. License: Apache-2.0.
