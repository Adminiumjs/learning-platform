/**
 * The start: one side per build (`src/surface.ts`), each loaded by its own
 * dynamic import inside a branch that folds at build time, so a bundle carries
 * only its side, and only the sample build carries the sample school.
 */
import { StrictMode, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { linkFromFragment } from "@adminiumjs/public-client";

import "./styles/classroom.css";
import "./styles/looks.css";

import { LanguageRoot } from "./i18n/index.tsx";
import { browserLanguages, keptLanguage, matchLanguage, pickLanguage, setLanguage } from "./i18n/locale.ts";
import type { MessageKey } from "./i18n/messages.ts";
import { CONNECTED, DEMO, HOSTED, SAMPLE, SURFACE_SIDE } from "./surface.ts";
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
      <LanguageRoot>{node}</LanguageRoot>
    </StrictMode>,
  );
}

const systemTheme = (): "light" | "dark" => (typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

/** The customer side, on whichever source this build has. */
async function bootCustomer(): Promise<void> {
  let port: LearnerPort;
  // The demo build (under /demo/, for the website's card, T17) opens the demo's world; a plain sample build the sample.
  const demo = DEMO;
  if (demo) {
    const { startPort } = await import("./demo/bridge.ts");
    port = startPort();
  } else if (SAMPLE) {
    const { sampleSource } = await import("./data/sampleSource.ts");
    port = sampleSource();
  } else {
    const { resolveSurfaceConfig, surfaceClosed } = await import("./publicConfig.ts");
    const config = await resolveSurfaceConfig();
    if (config === null) {
      fail(surfaceClosed() ? "startup.closed" : "startup.noKey", surfaceClosed() ? "SURFACE_CLOSED" : "NO_BACKEND");
      return;
    }
    const [{ createPublicClient }, { keptSession, keepingFirstVisit }] = await Promise.all([import("@adminiumjs/public-client"), import("./data/keptSession.ts")]);
    // Somebody of the school who tries the checkout in Adminium's test mode: their writes say so, as Adminium asks.
    const trying = config.rehearsal?.csrfToken;
    const client = createPublicClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, humanCheck: { claim: true }, fetch: keepingFirstVisit(), ...(trying === undefined ? {} : { csrfToken: trying }), ...keptSession(config.publishableKey) });
    if (client === null) {
      fail("startup.noServer", "NO_BACKEND");
      return;
    }
    const [{ publicSource }, { rawDoors }] = await Promise.all([import("./data/publicSource.ts"), import("./data/doors.ts")]);
    // Somebody back from the payment page is still signed in; a device kept signed in (LA13) takes a new session before the first screen asks who is here.
    await client.resume().catch(() => false);
    port = publicSource(client, rawDoors({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, client, ...(trying === undefined ? {} : { csrfToken: trying }) }));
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
  // The person's own choice in this browser, else their account's language, else the browser's, else the school's.
  const kept = keptLanguage();
  setLanguage(kept ?? pickLanguage(matchLanguage(app.get().me?.language), ...browserLanguages(), app.get().school?.language));
  const { CustomerApp } = await import("./app/CustomerApp.tsx");
  render(<CustomerApp />);
  if (demo) (await import("./demo/bridge.ts")).attachDemoBridge();
}

/** The staff side: the staff config, the person's port, the address kept in step, then the screens (T16, T15). */
async function bootStaff(): Promise<void> {
  const { loadStaffConfig } = await import("./staffConnection.ts");
  const staffConfig = await loadStaffConfig().catch((error: unknown) => {
    fail({ text: error instanceof Error ? error.message : String(error) }, codeOf(error));
    return undefined;
  });
  if (staffConfig === undefined) return;
  if (staffConfig === null) {
    fail("startup.noConfig", "NO_BACKEND");
    return;
  }
  const [{ liveStaff }, { staff, goStaff }, { attachUrlSync }, { connectToHost }, { SURFACE_NAV, APP_KEY }, { schoolOf }] = await Promise.all([
    import("./staff/liveStaff.ts"),
    import("./staff/state.ts"),
    import("@adminiumjs/app-kit/url"),
    import("@adminiumjs/app-kit/embed"),
    import("./surface-nav.ts"),
    import("./data/schoolRow.ts"),
  ]);
  const { SURFACE_PARAMS } = await import("./surface-nav.ts");
  const port = liveStaff(staffConfig, async () => (await loadStaffConfig())?.csrfToken ?? null);
  // The school's own currency, before the first screen names an amount; a role that may not read it goes by the connection's.
  await port.rows("settings").catch(() => []);
  const theme = staffConfig.theme === "dark" || staffConfig.theme === "light" ? staffConfig.theme : systemTheme();
  staff.set({ port, theme, school: staffConfig.appName ?? "" });
  // The language the person chose in Adminium, else this browser's choice, else the browser's.
  setLanguage(pickLanguage(staffConfig.locale, keptLanguage(), ...browserLanguages()));

  type V = import("./surface-nav.ts").StaffView;
  let bridge: { navigated: (path: string) => void; embedded: boolean } | null = null;
  const sync = attachUrlSync<V>({
    nav: SURFACE_NAV.filter((e) => e.side === "staff") as unknown as readonly import("@adminiumjs/app-kit/url").SurfaceNavEntry<V>[],
    side: "staff",
    bakedBase: import.meta.env.BASE_URL,
    go: (view, rest) => goStaff(view, rest ?? null),
    current: () => staff.get().view,
    params: SURFACE_PARAMS.filter((e) => e.side === "staff") as unknown as readonly import("@adminiumjs/app-kit/url").SurfaceParamEntry<V>[],
    currentRest: () => staff.get().rest,
    onPath: (path) => bridge?.navigated(path),
  });
  bridge = await connectToHost(APP_KEY, "staff", sync.path(), {
    onTheme: (next) => staff.set({ theme: next === "dark" ? "dark" : "light" }),
    onPath: (path) => sync.applyPath(path),
  });
  staff.set({ embedded: bridge.embedded });
  staff.subscribe(sync.reflect);
  // The school's own name, from its settings row (the app's name as the operator renamed it until then).
  void port
    .rows("settings")
    .then((rows) => {
      const name = rows[0] === undefined ? "" : schoolOf(rows[0]).name;
      if (name !== "") staff.set({ school: name });
    })
    .catch(() => undefined);
  const { StaffApp } = await import("./app/StaffApp.tsx");
  render(<StaffApp />);
}

if (SURFACE_SIDE === "staff") void bootStaff();
else if (HOSTED || CONNECTED || SAMPLE) void bootCustomer().catch((error: unknown) => fail({ text: error instanceof Error ? error.message : String(error) }, codeOf(error)));
