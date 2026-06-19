import type { Theme } from "./theme.js";

// A clean, document-grade default theme. Conservative system fonts so it renders
// faithfully everywhere with no asset loading.
export const defaultTheme: Theme = {
  name: "default",
  version: "0.1.0",
  tokens: {
    fontBody:
      'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
    fontHeading:
      'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    fontMono:
      'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
    fontSizeBase: "16px",
    lineHeight: "1.6",
    scale: {
      h1: "2.25rem",
      h2: "1.75rem",
      h3: "1.375rem",
      h4: "1.15rem",
      h5: "1rem",
      h6: "0.875rem",
    },
    color: {
      text: "#1a1a1a",
      background: "#ffffff",
      muted: "#6b7280",
      link: "#2563eb",
      border: "#d1d5db",
      headerBackground: "#f3f4f6",
      codeBackground: "#f6f8fa",
    },
    space: {
      block: "1rem",
      cellPadding: "0.4rem 0.6rem",
    },
    maxWidth: "44rem",
  },
};
