// Decode an OTSL token stream into HTML table rows.
//
// Cell-starting tokens open a cell; ched/rhed/corn are header cells (<th>), the
// rest are <td>. <nl/> ends a row. The span tokens are continuations of an
// already-open cell: lcel extends the cell to its left (colspan), ucel the cell
// above (rowspan), xcel both. We track grid occupancy so spans resolve to real
// rowspan/colspan attributes; malformed spans fall back to a plain cell.

import { isElement, type DocNode } from "@vellix/core";
import { el } from "./html.js";

const HEADER_CELLS = new Set(["ched", "rhed", "corn"]);
const CELL_STARTS = new Set(["fcel", "ecel", "ched", "rhed", "corn", "srow"]);
const SPANS = new Set(["lcel", "ucel", "xcel"]);

interface Cell {
  tag: "th" | "td";
  r0: number;
  c0: number;
  r1: number;
  c1: number;
  nodes: DocNode[];
}

export function decodeTableRows(
  body: readonly DocNode[],
  renderChildren: (nodes: readonly DocNode[]) => string,
): string {
  const cells: Cell[] = [];
  const grid = new Map<string, Cell>();
  const key = (r: number, c: number) => `${r},${c}`;

  let r = 0;
  let c = 0;
  let current: Cell | null = null;

  const newCell = (tag: "th" | "td"): Cell => {
    const cell: Cell = { tag, r0: r, c0: c, r1: r, c1: c, nodes: [] };
    cells.push(cell);
    grid.set(key(r, c), cell);
    current = cell;
    c++;
    return cell;
  };

  for (const child of body) {
    if (isElement(child)) {
      const type = child.type;
      if (type === "nl") {
        r++;
        c = 0;
        current = null;
        continue;
      }
      if (CELL_STARTS.has(type)) {
        newCell(HEADER_CELLS.has(type) ? "th" : "td");
        continue;
      }
      if (SPANS.has(type)) {
        const left = grid.get(key(r, c - 1));
        const up = grid.get(key(r - 1, c));
        const cover = type === "lcel" ? left : type === "ucel" ? up : (left ?? up);
        if (cover) {
          cover.c1 = Math.max(cover.c1, c);
          cover.r1 = Math.max(cover.r1, r);
          grid.set(key(r, c), cover);
          current = cover;
          c++;
        } else {
          newCell("td"); // malformed span: degrade to a plain cell
        }
        continue;
      }
      // a non-token element is cell content
    }
    if (current) current.nodes.push(child);
  }

  if (cells.length === 0) return "";

  const maxRow = cells.reduce((m, cell) => Math.max(m, cell.r1), 0);
  let rows = "";
  for (let row = 0; row <= maxRow; row++) {
    const rowCells = cells
      .filter((cell) => cell.r0 === row)
      .sort((a, b) => a.c0 - b.c0);
    if (rowCells.length === 0) continue;
    let tr = "";
    for (const cell of rowCells) {
      const colspan = cell.c1 - cell.c0 + 1;
      const rowspan = cell.r1 - cell.r0 + 1;
      tr += el(
        cell.tag,
        {
          colspan: colspan > 1 ? String(colspan) : undefined,
          rowspan: rowspan > 1 ? String(rowspan) : undefined,
        },
        renderChildren(cell.nodes),
      );
    }
    rows += el("tr", {}, tr);
  }
  return rows;
}
