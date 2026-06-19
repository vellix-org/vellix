// Pure-JS structural validation — ships now, runs on the synchronous edit path.
// Each check corresponds to a real DocLang `nok_*` conformance fixture. Full
// XSD + Schematron validation is the deferred async (WASM) path; this catches the
// structural violations that matter for surgical editing without any dependency.

import { isElement, type DocNode, type DocTree } from "../model/node.js";
import { DOCLANG_VERSION, headRank, isHeadType, specFor } from "../model/schema.js";
import {
  makeResult,
  type ValidationIssue,
  type ValidationResult,
  type Validator,
} from "./validator.js";

const CELL_TOKENS = new Set([
  "fcel",
  "ecel",
  "ched",
  "rhed",
  "corn",
  "srow",
  "lcel",
  "ucel",
  "xcel",
]);
const LEVEL_RE = /^[1-9][0-9]*$/;

export class StructuralValidator implements Validator {
  validateTree(tree: DocTree): ValidationResult {
    const issues: ValidationIssue[] = [];
    checkRoot(tree, issues);
    visit(tree, false, issues);
    return makeResult(issues);
  }
}

function checkRoot(root: DocTree, issues: ValidationIssue[]): void {
  if (root.type !== "doclang") {
    issues.push({
      code: "root_element",
      message: `root must be <doclang>, found <${root.type}>`,
      severity: "error",
      nodeId: root.id,
    });
    return;
  }
  const version = root.attrs["version"];
  if (version !== undefined && version !== DOCLANG_VERSION) {
    issues.push({
      code: "unsupported_version",
      message: `document version "${version}" is not the supported ${DOCLANG_VERSION}`,
      severity: "error",
      nodeId: root.id,
    });
  }
}

// `inArbitrary` suppresses unknown-element warnings inside <head>/<custom>, whose
// content is intentionally arbitrary application data.
function visit(node: DocNode, inArbitrary: boolean, issues: ValidationIssue[]): void {
  if (isElement(node)) checkElement(node, inArbitrary, issues);
  const childArbitrary = inArbitrary || node.type === "custom" || node.type === "head";
  if (node.children !== undefined) {
    for (const c of node.children) visit(c, childArbitrary, issues);
  }
}

function checkElement(node: DocNode, inArbitrary: boolean, issues: ValidationIssue[]): void {
  const spec = specFor(node.type);
  if (spec === undefined) {
    if (!inArbitrary) {
      issues.push({
        code: "unknown_element",
        message: `unknown element <${node.type}> preserved`,
        severity: "warning",
        nodeId: node.id,
      });
    }
    return;
  }

  for (const attr of spec.requiredAttrs ?? []) {
    if (!(attr in node.attrs)) {
      issues.push({
        code: "missing_attr",
        message: `<${node.type}> requires @${attr}`,
        severity: "error",
        nodeId: node.id,
      });
    }
  }

  if ((node.type === "heading" || node.type === "field_heading") && "level" in node.attrs) {
    const level = node.attrs["level"]!;
    if (!LEVEL_RE.test(level)) {
      issues.push({
        code: "bad_level",
        message: `<${node.type}> @level "${level}" must be a positive integer`,
        severity: "error",
        nodeId: node.id,
      });
    }
  }

  checkHead(node, issues);
  if (node.type === "table") checkRectangular(node, issues);
}

/** The leading contiguous run of element-head children. */
function headItems(node: DocNode): DocNode[] {
  const out: DocNode[] = [];
  for (const c of node.children ?? []) {
    if (isElement(c) && isHeadType(c.type)) out.push(c);
    else break;
  }
  return out;
}

function checkHead(node: DocNode, issues: ValidationIssue[]): void {
  const head = headItems(node);
  if (head.length === 0) return;

  for (let i = 1; i < head.length; i++) {
    if (headRank(head[i]!.type) < headRank(head[i - 1]!.type)) {
      issues.push({
        code: "head_order",
        message: `element-head item <${head[i]!.type}> is out of order`,
        severity: "error",
        nodeId: head[i]!.id,
      });
      break;
    }
  }

  if (head.some((h) => h.type === "xref") && head.some((h) => h.type === "href")) {
    issues.push({
      code: "xref_href_exclusive",
      message: "<xref> and <href> are mutually exclusive in the element head",
      severity: "error",
      nodeId: node.id,
    });
  }

  const locations = head.filter((h) => h.type === "location").length;
  if (locations !== 0 && locations !== 4) {
    issues.push({
      code: "location_count",
      message: `element head has ${locations} <location> items; must be 0 or 4`,
      severity: "error",
      nodeId: node.id,
    });
  }
}

/**
 * OTSL rectangular rule: every <nl/>-terminated row must have an equal number of
 * cell tokens. A trailing run of cells with no closing <nl/> is the incomplete
 * current row and is exempt.
 */
function checkRectangular(table: DocNode, issues: ValidationIssue[]): void {
  const rows: number[] = [];
  let count = 0;
  for (const c of table.children ?? []) {
    if (!isElement(c)) continue;
    if (c.type === "nl") {
      rows.push(count);
      count = 0;
    } else if (CELL_TOKENS.has(c.type)) {
      count++;
    }
  }
  if (rows.length > 1) {
    const first = rows[0]!;
    if (rows.some((r) => r !== first)) {
      issues.push({
        code: "table_not_rectangular",
        message: `OTSL rows have unequal column counts (${rows.join(", ")})`,
        severity: "error",
        nodeId: table.id,
      });
    }
  }
}
