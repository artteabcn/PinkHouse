import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  // Playwright owns e2e/.
  test: { exclude: [...configDefaults.exclude, "e2e/**"] },
  resolve: {
    // Same "@/..." alias as tsconfig.json, so route handlers can be tested.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
