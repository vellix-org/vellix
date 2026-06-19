// A thin adapter over saxes. The rest of core depends only on this event
// interface, never on saxes directly — so the XML reader stays swappable and
// the SAX-specific quirks are quarantined here.

import { SaxesParser } from "saxes";
import { ParseError } from "../errors.js";

export interface XmlHandlers {
  onOpen(name: string, attrs: Record<string, string>): void;
  onClose(name: string): void;
  /** Character data. CDATA sections are delivered here too (already decoded). */
  onText(text: string): void;
  onComment(text: string): void;
  onPI(target: string, body: string): void;
}

export function readXml(xml: string, handlers: XmlHandlers): void {
  // xmlns:false (default) → attributes is a plain Record<string,string> and the
  // `xmlns` declaration is just an ordinary attribute, which is exactly how we
  // want to round-trip it. The `<?xml …?>` declaration is consumed internally by
  // saxes (emitted as "xmldecl", which we ignore), so it never reaches the tree.
  const parser = new SaxesParser({ fragment: false });

  let firstError: Error | undefined;
  parser.on("error", (e) => {
    if (firstError === undefined) firstError = e;
  });
  parser.on("opentag", (tag) => {
    handlers.onOpen(tag.name, tag.attributes as Record<string, string>);
  });
  parser.on("closetag", (tag) => {
    handlers.onClose(tag.name);
  });
  parser.on("text", (text) => {
    handlers.onText(text);
  });
  parser.on("cdata", (text) => {
    handlers.onText(text);
  });
  parser.on("comment", (text) => {
    handlers.onComment(text);
  });
  parser.on("processinginstruction", (pi) => {
    handlers.onPI(pi.target, pi.body);
  });

  try {
    parser.write(xml).close();
  } catch (e) {
    throw new ParseError(e instanceof Error ? e.message : String(e));
  }
  if (firstError !== undefined) {
    throw new ParseError(firstError.message);
  }
}
