# @vellix/render

A pure projection of a DocLang tree to an HTML/CSS view, under a theme. The same
`ResolvedTheme` drives the editor's live view and every export target, which is
what keeps WYSIWYG honest. Runs in Node and the browser.

```bash
npm install @vellix/render @vellix/core
```

## Usage

```ts
import { parse } from "@vellix/core";
import { render, resolveTheme, renderToHtmlDocument } from "@vellix/render";

const tree  = parse(xml);
const theme = resolveTheme("default");      // built-in name, or a Theme object

const { html, css } = render(tree, theme);  // pure: same inputs -> same output
const doc = renderToHtmlDocument(tree, theme); // self-contained <html> with <style>
```

## Design

- **Structure lives in the renderer, presentation in the theme.** `render` owns the
  universal DocLang→HTML mapping (headings→`h1..h6`, `text`→`p`, OTSL tables→
  `<table>` with computed `colspan`/`rowspan`, lists→`ul/ol` with explicit markers,
  inline formatting, links from `href` element-head items). A **theme** is declarative
  data — design tokens + per-type tag/class rules — compiled to a stylesheet. Themes
  are serializable, so referenced/versioned themes and inline-on-export work later.
- **Output is an HTML string + CSS**, not live DOM — pure, testable headlessly, and
  reused verbatim by HTML/PDF export.
- **Metadata is not rendered**: `<head>`, element-head items (`location`, `layer`,
  `thread`, `custom`, …), and comments are omitted from the view; `href` becomes a
  link and `caption` is rendered.
- **Lossless for the view**: unsupported elements fall back to a labelled container
  so no body content is dropped.

The stylesheet is scoped under `.vlx-doc`; the rendered root is
`<article class="vlx-doc">`.

## Status

Pre-alpha, v0.1 (headings, paragraphs, lists, links, basic tables, inline
formatting, figures, code). License: Apache-2.0.
