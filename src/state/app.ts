/**
 * The customer side's state: the screen on show, the school, who is signed in,
 * the modules (for the menus), the theme, and a toast. One store; the screens
 * read it with `useApp`.
 */
import { createStore, useStore } from "./store.ts";
import type { Catalogue } from "../data/catalogue.ts";
import type { Application, Holding, LearnerPort, Me, ModuleId, MyMembership, School } from "../data/port.ts";
import type { CustomerView } from "../surface-nav.ts";

/** What the signed-in learner holds, saved and applied for: read again after each sign-in and change. */
export interface Mine {
  holdings: Holding[];
  saved: string[];
  applications: Application[];
  memberships: MyMembership[];
  /** Seats bought (S21) or a referral link (S23): the avatar menu's extra items. */
  roles: { team: boolean; affiliate: boolean };
}

export interface AppState {
  port: LearnerPort | null;
  view: CustomerView;
  /** The screen's parameter (a course's id on `course` and `compare`), or null. */
  rest: string | null;
  /** Where a visitor goes once signed in: the screen that sent them to S6 (a way in, Join, Apply). */
  after: { view: CustomerView; rest: string | null; make?: boolean } | null;
  /** The courses search (the shell's box and S1's), "" for none. */
  query: string;
  catalogue: Catalogue | null;
  mine: Mine | null;
  theme: "light" | "dark";
  school: School | null;
  me: Me | null;
  modules: ReadonlySet<ModuleId> | null;
  /** The token of a sign-in link the page was opened with (`/c#<token>`), taken once by S6. */
  link: string | null;
  /** Can't reach the school: the honest state in place of the screen. */
  offline: boolean;
  toast: string | null;
  /** The student a guardian is looking at (G1's switcher), and G2's tab. */
  ward: string | null;
  wardTab: "timetable" | "grades" | "attendance" | "messages";
}

export const app = createStore<AppState>({
  port: null,
  view: "home",
  rest: null,
  after: null,
  query: "",
  catalogue: null,
  mine: null,
  theme: "light",
  school: null,
  me: null,
  modules: null,
  link: null,
  offline: false,
  toast: null,
  ward: null,
  wardTab: "grades",
});

export const useApp = <T,>(pick: (s: AppState) => T): T => useStore(app, pick);

export const go = (view: CustomerView, rest: string | null = null): void => {
  app.set({ view, rest });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};

/** The learner's own rows, or null for a visitor. */
async function readMine(port: LearnerPort, me: Me | null): Promise<Mine | null> {
  if (me === null) return null;
  const [holdings, saved, applications, memberships, roles] = await Promise.all([
    port.holdings(),
    port.saved(),
    port.applications(),
    port.memberships().catch(() => []),
    port.accountRoles().catch(() => ({ team: false, affiliate: false })),
  ]);
  return { holdings, saved, applications, memberships, roles };
}

/** Read the learner's rows again (after a save or an application). */
export async function refreshMine(): Promise<void> {
  const { port, me } = app.get();
  if (port === null) return;
  app.set({ mine: await readMine(port, me) });
}

/** The school, the modules and who is signed in, read again (after a sign-in, or Try again). */
export async function refresh(): Promise<void> {
  const port = app.get().port;
  if (port === null) return;
  try {
    const [school, modules, me, catalogue] = await Promise.all([port.school(), port.modules(), port.me(), app.get().catalogue ?? port.catalogue()]);
    const mine = await readMine(port, me);
    app.set({ school, modules, me, catalogue, mine, offline: false });
  } catch {
    app.set({ offline: true });
  }
}

/** Nobody's page until it is read whose it is: a session that changed hands never shows one person's rows under another's name. */
export const forgetWho = (): void => app.set({ me: null, mine: null });

/**
 * On a device several people use, somebody else may have signed in on another tab. A page looked at again asks who is
 * signed in now, and starts over where it is another person, or nobody.
 */
export async function stillThem(): Promise<void> {
  const { port, me } = app.get();
  if (port === null || me === null) return;
  const now = await port.me().catch(() => me);
  if (app.get().me?.id !== me.id || now?.id === me.id) return;
  forgetWho();
  await refresh();
}

/** Send a visitor to S6, and back to this screen once signed in; with `make`, to the form for a new account. */
export function signInThen(view: CustomerView, rest: string | null = null, make = false): void {
  app.set({ after: { view, rest, make } });
  go("signin");
}

export async function signOut(everywhere: boolean): Promise<void> {
  const port = app.get().port;
  if (port === null) return;
  await (everywhere ? port.signOutEverywhere() : port.signOut());
  app.set({ me: null, mine: null, toast: everywhere ? "state.signedOutEverywhere" : "state.signedOut" });
  go("home");
}

/** Save or unsave a course (S2, S17), then read the saved list again. */
export async function setSaved(courseId: string, on: boolean): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  try {
    await port.setSaved(courseId, on);
    await refreshMine();
    app.set({ toast: on ? "saved.added" : "saved.removed" });
  } catch {
    app.set({ toast: "state.notSaved" });
  }
}
