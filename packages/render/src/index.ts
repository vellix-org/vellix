// @vellix/render — public surface.

export { render, renderToHtmlDocument, type RenderResult } from "./render.js";
export { resolveTheme, compileCss } from "./resolve.js";
export { defaultTheme } from "./default-theme.js";
export {
  type Theme,
  type ResolvedTheme,
  type TokenSet,
  type ElementRule,
  type PageRules,
} from "./theme.js";
