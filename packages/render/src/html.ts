// Minimal HTML string helpers. render emits an HTML string (not live DOM) so the
// function is pure, testable in Node, and reused verbatim by HTML/PDF export.

export function escapeHtmlText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeHtmlAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

export function attrsStr(map: Record<string, string | undefined>): string {
  let out = "";
  for (const [k, v] of Object.entries(map)) {
    if (v !== undefined) out += ` ${k}="${escapeHtmlAttr(v)}"`;
  }
  return out;
}

export function el(tag: string, attributes: Record<string, string | undefined>, inner: string): string {
  return `<${tag}${attrsStr(attributes)}>${inner}</${tag}>`;
}

export function voidEl(tag: string, attributes: Record<string, string | undefined>): string {
  return `<${tag}${attrsStr(attributes)}>`;
}
