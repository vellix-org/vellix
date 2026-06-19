import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts"],
    environment: "node",
    // Resolve workspace packages to their TS source so tests run against live
    // code without a prior build step.
    alias: {
      "@vellix/core": r("./packages/core/src/index.ts"),
      "@vellix/render": r("./packages/render/src/index.ts"),
    },
  },
});
