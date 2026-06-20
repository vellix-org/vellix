import type { ResolvedTheme, Theme, TokenSet } from "./theme.js";
import { defaultTheme } from "./default-theme.js";

const BUILTIN: Record<string, Theme> = {
  default: defaultTheme,
};

/**
 * Resolve a theme reference to a ResolvedTheme (with its stylesheet compiled).
 * v0.1 supports bundled resolution: a built-in name ("default") or a Theme object.
 * Referenced/registry resolution is a later mode behind the same signature.
 */
export function resolveTheme(ref: string | Theme): ResolvedTheme {
  const theme = typeof ref === "string" ? lookup(ref) : ref;
  const resolved: ResolvedTheme = {
    name: theme.name,
    version: theme.version,
    tokens: theme.tokens,
    rules: theme.rules ?? {},
    css: compileCss(theme),
  };
  if (theme.page !== undefined) resolved.page = theme.page;
  return resolved;
}

function lookup(name: string): Theme {
  const theme = BUILTIN[name];
  if (theme === undefined) {
    throw new Error(`unknown theme "${name}" (known: ${Object.keys(BUILTIN).join(", ")})`);
  }
  return theme;
}

function vars(t: TokenSet): string {
  const lines = [
    `--vlx-font-body: ${t.fontBody};`,
    `--vlx-font-heading: ${t.fontHeading};`,
    `--vlx-font-mono: ${t.fontMono};`,
    `--vlx-font-size: ${t.fontSizeBase};`,
    `--vlx-line-height: ${t.lineHeight};`,
    `--vlx-h1: ${t.scale.h1};`,
    `--vlx-h2: ${t.scale.h2};`,
    `--vlx-h3: ${t.scale.h3};`,
    `--vlx-h4: ${t.scale.h4};`,
    `--vlx-h5: ${t.scale.h5};`,
    `--vlx-h6: ${t.scale.h6};`,
    `--vlx-color-text: ${t.color.text};`,
    `--vlx-color-bg: ${t.color.background};`,
    `--vlx-color-muted: ${t.color.muted};`,
    `--vlx-color-link: ${t.color.link};`,
    `--vlx-color-border: ${t.color.border};`,
    `--vlx-color-header-bg: ${t.color.headerBackground};`,
    `--vlx-color-code-bg: ${t.color.codeBackground};`,
    `--vlx-space-block: ${t.space.block};`,
    `--vlx-cell-padding: ${t.space.cellPadding};`,
    `--vlx-max-width: ${t.maxWidth};`,
  ];
  return lines.map((l) => `  ${l}`).join("\n");
}

/** Compile tokens + rules into a stylesheet scoped under `.vlx-doc`. */
export function compileCss(theme: Theme): string {
  const t = theme.tokens;
  const css = `.vlx-doc {
${vars(t)}
  font-family: var(--vlx-font-body);
  font-size: var(--vlx-font-size);
  line-height: var(--vlx-line-height);
  color: var(--vlx-color-text);
  background: var(--vlx-color-bg);
  max-width: var(--vlx-max-width);
  margin: 0 auto;
}
.vlx-doc h1, .vlx-doc h2, .vlx-doc h3, .vlx-doc h4, .vlx-doc h5, .vlx-doc h6 {
  font-family: var(--vlx-font-heading);
  line-height: 1.25;
  margin: calc(var(--vlx-space-block) * 1.5) 0 var(--vlx-space-block);
}
.vlx-doc h1 { font-size: var(--vlx-h1); }
.vlx-doc h2 { font-size: var(--vlx-h2); }
.vlx-doc h3 { font-size: var(--vlx-h3); }
.vlx-doc h4 { font-size: var(--vlx-h4); }
.vlx-doc h5 { font-size: var(--vlx-h5); }
.vlx-doc h6 { font-size: var(--vlx-h6); color: var(--vlx-color-muted); }
.vlx-doc p { margin: 0 0 var(--vlx-space-block); }
.vlx-doc a.vlx-link { color: var(--vlx-color-link); }
.vlx-doc ul.vlx-list, .vlx-doc ol.vlx-list { list-style: none; margin: 0 0 var(--vlx-space-block); padding-left: 1rem; }
.vlx-doc li.vlx-item { margin: 0.2rem 0; }
.vlx-doc .vlx-marker-box { display: inline-block; margin-right: 0.4rem; color: var(--vlx-color-muted); }
.vlx-doc table.vlx-table { border-collapse: collapse; margin: 0 0 var(--vlx-space-block); }
.vlx-doc table.vlx-table th, .vlx-doc table.vlx-table td {
  border: 1px solid var(--vlx-color-border);
  padding: var(--vlx-cell-padding);
  text-align: left;
  vertical-align: top;
}
.vlx-doc table.vlx-table th { background: var(--vlx-color-header-bg); font-weight: 600; }
.vlx-doc .vlx-content { white-space: pre-wrap; }
.vlx-doc pre.vlx-code { background: var(--vlx-color-code-bg); padding: var(--vlx-space-block); overflow-x: auto; }
.vlx-doc code, .vlx-doc pre.vlx-code, .vlx-doc .vlx-formula { font-family: var(--vlx-font-mono); }
.vlx-doc figure.vlx-figure { margin: 0 0 var(--vlx-space-block); }
.vlx-doc figure.vlx-figure img { max-width: 100%; height: auto; }
.vlx-doc figcaption, .vlx-doc .vlx-caption { color: var(--vlx-color-muted); font-size: 0.9em; }
.vlx-doc .vlx-hint { border-bottom: 1px dotted var(--vlx-color-muted); cursor: help; }
.vlx-doc .vlx-handwriting { font-style: italic; }`;

  return theme.extraCss ? `${css}\n${theme.extraCss}` : css;
}
