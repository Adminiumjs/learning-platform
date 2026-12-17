/**
 * The customer side's state: the screen on show, the school, who is signed in,
 * the modules (for the menus), the theme, and a toast. One store; the screens
 * read it with `useApp`.
 */
import { createStore, useStore } from "./store.ts";
import type { LearnerPort, Me, ModuleId, School } from "../data/port.ts";
import type { CustomerView } from "../surface-nav.ts";

export interface AppState {
  port: LearnerPort | null;
  view: CustomerView;
  theme: "light" | "dark";
  school: School | null;
  me: Me | null;
  modules: ReadonlySet<ModuleId> | null;
  /** The token of a sign-in link the page was opened with (`/c#<token>`), taken once by S6. */
  link: string | null;
  /** Can't reach the school: the honest state in place of the screen. */
  offline: boolean;
  toast: string | null;
}

export const app = createStore<AppState>({
  port: null,
  view: "home",
  theme: "light",
  school: null,
  me: null,
  modules: null,
  link: null,
  offline: false,
  toast: null,
});

export const useApp = <T,>(pick: (s: AppState) => T): T => useStore(app, pick);

export const go = (view: CustomerView): void => {
  app.set({ view });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};

/** The school, the modules and who is signed in, read again (after a sign-in, or Try again). */
export async function refresh(): Promise<void> {
  const port = app.get().port;
  if (port === null) return;
  try {
    const [school, modules, me] = await Promise.all([port.school(), port.modules(), port.me()]);
    app.set({ school, modules, me, offline: false });
  } catch {
    app.set({ offline: true });
  }
}

export async function signOut(everywhere: boolean): Promise<void> {
  const port = app.get().port;
  if (port === null) return;
  await (everywhere ? port.signOutEverywhere() : port.signOut());
  app.set({ me: null, toast: everywhere ? "state.signedOutEverywhere" : "state.signedOut" });
  go("home");
}
