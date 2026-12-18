import { adminiumApp } from "@adminiumjs/app-kit/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type UserConfig } from "vite";
import { configDefaults } from "vitest/config";
import type { InlineConfig } from "vitest/node";

import { DEMO_CARD } from "./src/demo/card.ts";
import { MESSAGES } from "./src/i18n/messages.ts";
import { APP_KEY, APP_LABEL_KEY, SURFACE_NAV } from "./src/surface-nav.ts";

// https://vite.dev/config/
/*
 * The kit's plugin defines every build flag (so a flag that is unset folds to
 * "" in every build and `src/surface.ts` folds), proxies the hosted dev
 * server's `/api`, and writes `surface.json` beside a surface build's index
 * from the same nav the app routes with, and `demo.json` beside the demo build's (`build:demo`, T17).
 *
 * `gallery.html` is a dev-only page: the comps' boards drawn from the real
 * components, beside each other, for the fidelity check. It is never built.
 */
const config: UserConfig & { test: InlineConfig } = {
  plugins: [react(), adminiumApp({ emit: { surface: { appKey: APP_KEY, appLabelKey: APP_LABEL_KEY, nav: SURFACE_NAV, messages: MESSAGES }, demo: { ...DEMO_CARD, messages: MESSAGES } } })],
  test: {
    exclude: [...configDefaults.exclude],
    testTimeout: 30_000,
  },
  build: {
    rollupOptions: {
      input: "index.html",
      output: {
        // React barely changes between releases and the icons are the biggest dependency: two vendor chunks.
        manualChunks: { react: ["react", "react-dom", "react-dom/client"], icons: ["lucide-react"] },
      },
    },
  },
};

export default defineConfig(config);
