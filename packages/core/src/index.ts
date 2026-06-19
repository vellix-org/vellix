// @vellix/core — public surface.

export {
  type NodeId,
  type ContentModel,
  type DocNode,
  type DocTree,
  TEXT,
  COMMENT,
  PI,
  makeElement,
  makeText,
  makeComment,
  isElement,
  isText,
} from "./model/node.js";

export {
  DOCLANG_NS,
  DOCLANG_VERSION,
} from "./model/schema.js";

export { parse } from "./parse/build-tree.js";
export { serialize } from "./serialize/canonical.js";
export { canonicalize } from "./canonicalize.js";

export {
  VellixError,
  ParseError,
  OperationError,
  ValidationFailedError,
} from "./errors.js";
