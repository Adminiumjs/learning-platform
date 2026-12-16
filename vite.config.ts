import { adminiumApp } from "@adminiumjs/app-kit/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type UserConfig } from "vite";
import { configDefaults } from "vitest/config";
import type { InlineConfig } from "vitest/node";

// https://vite.dev/config/
/*
 * The kit's plugin defines every build flag (so a flag that is unset folds to
 * "" in every build) and proxies the hosted dev server's `/api`. The surface
 * and demo emitters join once the screens exist (plan 92 T14–T17).
 */
const config: UserConfig & { test: InlineConfig } = {
  plugins: [react(), adminiumApp({})],
  test: {
    exclude: [...configDefaults.exclude],
    testTimeout: 30_000,
  },
};

export default defineConfig(config);
