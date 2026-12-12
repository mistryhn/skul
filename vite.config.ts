import { defineConfig } from "vitest/config";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  server: { port: 5174, strictPort: true },
  test: { environment: "node", testTimeout: 60_000 },
});
