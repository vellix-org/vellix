// Theme types. A theme is declarative DATA — design tokens + per-element style
// rules — so it is serializable. That is what lets referenced/versioned themes
// and inline-on-export work later without shipping code. Document STRUCTURE lives
// in the renderer (universal); a theme carries only presentation.

export interface TokenSet {
  fontBody: string;
  fontHeading: string;
  fontMono: string;
  fontSizeBase: string;
  lineHeight: string;
  /** Heading type scale, h1..h6. */
  scale: Record<"h1" | "h2" | "h3" | "h4" | "h5" | "h6", string>;
  color: {
    text: string;
    background: string;
    muted: string;
    link: string;
    border: string;
    headerBackground: string;
    codeBackground: string;
  };
  space: {
    block: string;
    cellPadding: string;
  };
  maxWidth: string;
}

/** Per-element presentation override. Structure (the HTML tag chosen for a given
 *  DocLang type) is the renderer's job; a rule can still override the tag/class. */
export interface ElementRule {
  tag?: string;
  class?: string;
}

export interface PageRules {
  size?: string;
  margin?: string;
}

export interface Theme {
  name: string;
  version: string;
  tokens: TokenSet;
  rules?: Record<string, ElementRule>;
  page?: PageRules;
  /** Extra CSS appended after the compiled stylesheet. */
  extraCss?: string;
}

/** A theme with its stylesheet compiled. The editor renderer and every export
 *  renderer consume this same object — the invariant that keeps WYSIWYG honest. */
export interface ResolvedTheme {
  name: string;
  version: string;
  tokens: TokenSet;
  rules: Record<string, ElementRule>;
  page?: PageRules;
  /** Compiled stylesheet, scoped under `.vlx-doc`. */
  css: string;
}
