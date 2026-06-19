// render(tree, theme) -> { html, css }: a pure projection of the DocLang tree to
// semantic HTML. STRUCTURE (which tag a DocLang type becomes) lives here and is
// universal; the theme supplies presentation (the compiled stylesheet) plus
// optional per-type tag/class overrides. Metadata — <head>, element-head items,
// comments — is not part of the rendered view and is skipped.

import { COMMENT, isElement, PI, TEXT, type DocNode, type DocTree } from "@vellix/core";
import type { ResolvedTheme } from "./theme.js";
import { el, escapeHtmlText, voidEl } from "./html.js";
import { decodeTableRows } from "./table.js";

export interface RenderResult {
  html: string;
  css: string;
}

const HEAD_TYPES = new Set([
  "label",
  "thread",
  "xref",
  "href",
  "layer",
  "location",
  "caption",
  "custom",
]);

// Element-head metadata that is never part of the rendered view, even when it
// appears loose among virtual-text content (e.g. a list item's locations). href
// and caption are excluded — they carry rendered meaning and are consumed by the
// owning element via splitHead.
const SKIP_TYPES = new Set(["label", "thread", "xref", "href", "layer", "location", "custom"]);

const INLINE_TAG: Record<string, string> = {
  bold: "strong",
  italic: "em",
  underline: "u",
  strikethrough: "s",
  superscript: "sup",
  subscript: "sub",
};

const GENERIC: Record<string, { tag: string; class: string }> = {
  doclang: { tag: "article", class: "vlx-doc" },
  text: { tag: "p", class: "vlx-text" },
  key: { tag: "span", class: "vlx-key" },
  value: { tag: "span", class: "vlx-value" },
  marker: { tag: "span", class: "vlx-marker" },
  hint: { tag: "span", class: "vlx-hint" },
  formula: { tag: "span", class: "vlx-formula" },
  page_header: { tag: "header", class: "vlx-page-header" },
  page_footer: { tag: "footer", class: "vlx-page-footer" },
  group: { tag: "div", class: "vlx-group" },
  field_region: { tag: "div", class: "vlx-field-region" },
  field_item: { tag: "div", class: "vlx-field-item" },
  footnote: { tag: "aside", class: "vlx-footnote" },
  index: { tag: "div", class: "vlx-index" },
};

export function render(tree: DocTree, theme: ResolvedTheme): RenderResult {
  return { html: renderNode(tree, theme), css: theme.css };
}

/** Convenience: a complete, self-contained HTML document (style inlined). */
export function renderToHtmlDocument(tree: DocTree, theme: ResolvedTheme): string {
  const { html, css } = render(tree, theme);
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><style>
${css}
</style></head>
<body>
${html}
</body>
</html>`;
}

function renderNode(node: DocNode, theme: ResolvedTheme): string {
  switch (node.type) {
    case TEXT:
      return escapeHtmlText(node.text ?? "");
    case COMMENT:
    case PI:
      return "";
    case "head":
      return ""; // document metadata is not part of the rendered view
  }
  if (SKIP_TYPES.has(node.type)) return ""; // loose element-head metadata
  return renderElement(node, theme);
}

function renderChildren(nodes: readonly DocNode[], theme: ResolvedTheme): string {
  let out = "";
  for (const n of nodes) out += renderNode(n, theme);
  return out;
}

function splitHead(node: DocNode): { head: DocNode[]; body: DocNode[] } {
  const children = node.children ?? [];
  let i = 0;
  while (i < children.length) {
    const c = children[i]!;
    if (isElement(c) && HEAD_TYPES.has(c.type)) i++;
    else break;
  }
  return { head: children.slice(0, i), body: children.slice(i) };
}

function maybeLink(href: string | undefined, inner: string): string {
  return href === undefined ? inner : el("a", { class: "vlx-link", href }, inner);
}

function renderCaption(node: DocNode, theme: ResolvedTheme, tag: string): string {
  const { body } = splitHead(node);
  return el(tag, { class: "vlx-caption" }, renderChildren(body, theme));
}

function clampLevel(value: string | undefined): number {
  const n = value === undefined ? 1 : Number.parseInt(value, 10);
  if (Number.isNaN(n)) return 1;
  return Math.min(6, Math.max(1, n));
}

function renderElement(node: DocNode, theme: ResolvedTheme): string {
  const { head, body } = splitHead(node);
  const href = head.find((h) => h.type === "href")?.attrs["uri"];
  const captionNode = head.find((h) => h.type === "caption");
  const type = node.type;

  if (type === "heading" || type === "field_heading") {
    return el(`h${clampLevel(node.attrs["level"])}`, { class: "vlx-heading" }, maybeLink(href, renderChildren(body, theme)));
  }
  if (type === "list") return renderList(node, body, theme, captionNode);
  if (type === "table") {
    const caption = captionNode ? renderCaption(captionNode, theme, "caption") : "";
    const rows = decodeTableRows(body, (nodes) => renderChildren(nodes, theme));
    return el("table", { class: "vlx-table" }, caption + el("tbody", {}, rows));
  }
  if (type === "picture") return renderPicture(body, theme, captionNode, href);
  if (type === "content") return el("span", { class: "vlx-content" }, renderChildren(body, theme));
  if (type === "code") return el("pre", { class: "vlx-code" }, el("code", {}, renderChildren(body, theme)));
  if (type === "checkbox") {
    const checked = node.attrs["class"] === "selected";
    return voidEl("input", { type: "checkbox", disabled: "", ...(checked ? { checked: "" } : {}) });
  }
  if (type === "page_break") return '<hr class="vlx-page-break">';
  if (type === "rtl") return el("span", { dir: "rtl", class: "vlx-rtl" }, renderChildren(body, theme));
  if (type === "handwriting") return el("span", { class: "vlx-handwriting" }, renderChildren(body, theme));

  const inlineTag = INLINE_TAG[type];
  if (inlineTag !== undefined) return el(inlineTag, {}, maybeLink(href, renderChildren(body, theme)));

  return renderGeneric(node, body, theme, href, captionNode);
}

interface ListItem {
  marker: string;
  content: DocNode[];
}

function renderList(
  node: DocNode,
  body: readonly DocNode[],
  theme: ResolvedTheme,
  captionNode: DocNode | undefined,
): string {
  const tag = node.attrs["class"] === "ordered" ? "ol" : "ul";
  // DocLang list markers are explicit (carried in <ldiv>), so we suppress native
  // bullets (list-style:none in CSS) and render each item's marker as a prefix.
  const items: ListItem[] = [];
  let current: ListItem | undefined;
  for (const child of body) {
    if (isElement(child) && child.type === "ldiv") {
      current = { marker: renderChildren(child.children ?? [], theme), content: [] };
      items.push(current);
    } else {
      if (current === undefined) {
        current = { marker: "", content: [] };
        items.push(current);
      }
      current.content.push(child);
    }
  }
  const lis = items
    .map((item) => {
      const marker = item.marker === "" ? "" : el("span", { class: "vlx-marker-box" }, item.marker);
      return el("li", { class: "vlx-item" }, marker + renderChildren(item.content, theme));
    })
    .join("");
  const caption = captionNode ? renderCaption(captionNode, theme, "div") : "";
  return caption + el(tag, { class: "vlx-list" }, lis);
}

function renderPicture(
  body: readonly DocNode[],
  theme: ResolvedTheme,
  captionNode: DocNode | undefined,
  href: string | undefined,
): string {
  const srcUri = body.find((c) => isElement(c) && c.type === "src")?.attrs["uri"];
  const img = srcUri !== undefined ? voidEl("img", { src: srcUri, alt: "" }) : "";
  const linked = maybeLink(href, img);
  const rest = renderChildren(
    body.filter((c) => !(isElement(c) && c.type === "src")),
    theme,
  );
  const caption = captionNode ? renderCaption(captionNode, theme, "figcaption") : "";
  return el("figure", { class: "vlx-figure" }, linked + rest + caption);
}

function renderGeneric(
  node: DocNode,
  body: readonly DocNode[],
  theme: ResolvedTheme,
  href: string | undefined,
  captionNode: DocNode | undefined,
): string {
  const g = GENERIC[node.type] ?? { tag: "div", class: "vlx-node" };
  const rule = theme.rules[node.type];
  const tag = rule?.tag ?? g.tag;
  let klass = g.class === "vlx-node" ? `vlx-node` : g.class;
  if (rule?.class) klass += ` ${rule.class}`;
  const caption = captionNode ? renderCaption(captionNode, theme, "div") : "";
  const inner = caption + maybeLink(href, renderChildren(body, theme));
  const attributes: Record<string, string | undefined> = { class: klass };
  if (g.class === "vlx-node") attributes["data-vlx-type"] = node.type; // surface unknowns
  return el(tag, attributes, inner);
}
