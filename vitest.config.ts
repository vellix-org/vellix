import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts"],
    environment: "node",
    alias: {
      "@vellix/core": r("./packages/core/src/index.ts"),
      "@vellix/io": r("./packages/io/src/index.ts"),
      "@vellix/ai": r("./packages/ai/src/index.ts"),
    },
  },
});
