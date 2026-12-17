/**
 * The start: one side per build (`src/surface.ts`), each loaded by its own
 * dynamic import inside a branch that folds at build time, so a bundle carries
 * only its side, and only the sample build carries the sample school.
 */
import { StrictMode, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { linkFromFragment } from "@adminiumjs/public-client";

import "./styles/classroom.css";

import { I18nProvider } from "./i18n/index.tsx";
import type { MessageKey } from "./i18n/messages.ts";
import { CONNECTED, HOSTED, SAMPLE, SURFACE_SIDE } from "./surface.ts";
import { showStartupFailure } from "./startupFailure.ts";
import type { LearnerPort } from "./data/port.ts";

const container = document.getElementById("root");
if (container === null) throw new Error("Missing #root: check index.html");
const mount: HTMLElement = container;

const fail = (what: MessageKey | { text: string }, code: string | null) => showStartupFailure(mount, what, code);
const codeOf = (error: unknown): string | null => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : null;
};

function render(node: ReactElement): void {
  createRoot(mount).render(
    <StrictMode>
      <I18nProvider>{node}</I18nProvider>
    </StrictMode>,
  );
}

const systemTheme = (): "light" | "dark" => (typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

/** The customer side, on whichever source this build has. */
async function bootCustomer(): Promise<void> {
  let port: LearnerPort;
  if (SAMPLE) {
    const { sampleSource } = await import("./data/sampleSource.ts");
    port = sampleSource();
  } else {
    const { resolveSurfaceConfig, surfaceClosed } = await import("./publicConfig.ts");
    const config = await resolveSurfaceConfig();
    if (config === null) {
      fail(surfaceClosed() ? "startup.closed" : "startup.noKey", surfaceClosed() ? "SURFACE_CLOSED" : "NO_BACKEND");
      return;
    }
    const { createPublicClient } = await import("@adminiumjs/public-client");
    const client = createPublicClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, humanCheck: { claim: true } });
    if (client === null) {
      fail("startup.noServer", "NO_BACKEND");
      return;
    }
    const { publicSource } = await import("./data/publicSource.ts");
    port = publicSource(client);
  }

  const [{ app, go, refresh }, { attachUrlSync }, { connectToHost }, { SURFACE_NAV, APP_KEY }] = await Promise.all([
    import("./state/app.ts"),
    import("@adminiumjs/app-kit/url"),
    import("@adminiumjs/app-kit/embed"),
    import("./surface-nav.ts"),
  ]);
  const { SURFACE_PARAMS } = await import("./surface-nav.ts");
  // A sign-in link carries its token in the fragment (`/c#<token>`): taken before the address is kept in step, and
  // wiped from the address at once so it is not shared or kept in history.
  const fromLink = linkFromFragment(location.hash);
  if (fromLink !== null) history.replaceState(null, "", `${location.pathname}${location.search}`);
  app.set({ port, theme: systemTheme(), link: fromLink?.token ?? null, ...(fromLink !== null ? { view: "signin" as const } : {}) });

  type V = import("./surface-nav.ts").CustomerView;
  let bridge: { navigated: (path: string) => void } | null = null;
  const sync = attachUrlSync<V>({
    nav: SURFACE_NAV.filter((e) => e.side === "customer") as unknown as readonly import("@adminiumjs/app-kit/url").SurfaceNavEntry<V>[],
    side: "customer",
    bakedBase: import.meta.env.BASE_URL,
    go: (view, rest) => go(view, rest ?? null),
    current: () => app.get().view,
    params: SURFACE_PARAMS.filter((e) => e.side === "customer") as unknown as readonly import("@adminiumjs/app-kit/url").SurfaceParamEntry<V>[],
    currentRest: () => app.get().rest,
    onPath: (path) => bridge?.navigated(path),
  });
  bridge = await connectToHost(APP_KEY, "customer", sync.path(), {
    onTheme: (theme) => app.set({ theme: theme === "dark" ? "dark" : "light" }),
    onPath: (path) => sync.applyPath(path),
  });
  app.subscribe(sync.reflect);
  await refresh();
  const { CustomerApp } = await import("./app/CustomerApp.tsx");
  render(<CustomerApp />);
}

/** The staff side: the staff config, then T16's screens. */
async function bootStaff(): Promise<void> {
  const { loadStaffConfig } = await import("./staffConnection.ts");
  const staff = await loadStaffConfig().catch((error: unknown) => {
    fail({ text: error instanceof Error ? error.message : String(error) }, codeOf(error));
    return undefined;
  });
  if (staff === undefined) return;
  if (staff === null) {
    fail("startup.noConfig", "NO_BACKEND");
    return;
  }
  const { StaffApp } = await import("./app/StaffApp.tsx");
  render(<StaffApp />);
}

if (SURFACE_SIDE === "staff") void bootStaff();
else if (HOSTED || CONNECTED || SAMPLE) void bootCustomer().catch((error: unknown) => fail({ text: error instanceof Error ? error.message : String(error) }, codeOf(error)));
