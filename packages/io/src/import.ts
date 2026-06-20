import {
  makeElement,
  DOCLANG_NS,
  DOCLANG_VERSION,
  type DocTree,
  type NodeId,
  type Operation,
  type OperationBatch,
} from "@vellix/core";
import { blocksFromMarkdown } from "./markdown.js";

/**
 * Import markdown as a complete DocLang document. This is the ergonomic path for
 * `vellix import notes.md` / starting a new doc from markdown:
 * `createEngine(importMarkdownToTree(md))`.
 */
export function importMarkdownToTree(md: string): DocTree {
  return makeElement(
    "doclang",
    { xmlns: DOCLANG_NS, version: DOCLANG_VERSION },
    blocksFromMarkdown(md),
  );
}

/**
 * Import markdown as an OperationBatch that inserts the parsed top-level blocks
 * under `parentId` (origin "import"). This is the operation-form for importing
 * markdown INTO an existing document via `engine.apply(...)`.
 */
export function importMarkdownBatch(
  md: string,
  parentId: NodeId,
  index = 0,
): OperationBatch {
  const ops: Operation[] = blocksFromMarkdown(md).map((node, i) => ({
    kind: "insertNode",
    parentId,
    index: index + i,
    node,
  }));
  return { ops, origin: "import" };
}
