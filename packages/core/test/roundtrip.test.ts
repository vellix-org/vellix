import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parse } from "../src/parse/build-tree.js";
import { serialize } from "../src/serialize/canonical.js";
import { canonicalize } from "../src/canonicalize.js";
import { stripIds, collectIds } from "./helpers.js";

const here = dirname(fileURLToPath(import.meta.url));
const validDir = join(here, "fixtures/doclang/valid");
const validFiles = readdirSync(validDir).filter((f) => f.endsWith(".dclg.xml"));

describe("round-trip gate on real DocLang fixtures", () => {
  it("has fixtures to test", () => {
    expect(validFiles.length).toBeGreaterThanOrEqual(10);
  });

  for (const f of validFiles) {
    const raw = readFileSync(join(validDir, f), "utf8");

    it(`canonicalize is idempotent: ${f}`, () => {
      const once = canonicalize(raw);
      const twice = canonicalize(once);
      expect(twice).toBe(once);
    });

    it(`round-trips modulo ids: ${f}`, () => {
      const t1 = parse(raw);
      const t2 = parse(serialize(t1));
      expect(stripIds(t2)).toEqual(stripIds(t1));
    });

    it(`never leaks a node id into serialized output: ${f}`, () => {
      const tree = parse(raw);
      const out = serialize(tree);
      for (const id of collectIds(tree)) {
        expect(out.includes(id)).toBe(false);
      }
    });
  }
});
