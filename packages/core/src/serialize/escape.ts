// Canonical XML escaping.
//
// Text: escape & < > unconditionally. Escaping `>` always is intentional — it
// removes the `]]>` hazard and keeps escaping idempotent.
// Attributes: escape & < " plus the whitespace characters tab/newline/CR as
// numeric refs, so XML attribute-value normalization cannot alter them.

export function escapeText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;")
    .replace(/\t/g, "&#9;")
    .replace(/\n/g, "&#10;")
    .replace(/\r/g, "&#13;");
}
