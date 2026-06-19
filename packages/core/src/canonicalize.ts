import { parse } from "./parse/build-tree.js";
import { serialize } from "./serialize/canonical.js";

/** Canonicalize DocLang XML: canonicalize(x) = serialize(parse(x)). Idempotent. */
export function canonicalize(xml: string): string {
  return serialize(parse(xml));
}
