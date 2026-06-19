import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { canonicalize } from "../src/canonicalize.js";

const here = dirname(fileURLToPath(import.meta.url));
const validDir = join(here, "fixtures/doclang/valid");
const goldenDir = join(here, "fixtures/doclang/golden");
const files = readdirSync(validDir).filter((f) => f.endsWith(".dclg.xml"));

describe("golden canonical output (drift guard)", () => {
  for (const f of files) {
    const name = f.replace(/\.dclg\.xml$/, "");
    it(`matches golden: ${name}`, () => {
      const raw = readFileSync(join(validDir, f), "utf8");
      const golden = readFileSync(join(goldenDir, `${name}.canonical.xml`), "utf8");
      expect(canonicalize(raw)).toBe(golden);
    });
  }
});
