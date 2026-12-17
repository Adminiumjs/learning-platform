/**
 * Which customer screen serves which doors (`src/manifest/doors.ts`), and so
 * which screens a build may offer. On the sample source every built screen is
 * offered; on the public source a screen whose doors wait on an engine change
 * (LA1, LA4, LA10…) stays out of the menus, so a learner never meets a dead
 * button. Each slice adds its screens here; `screens.test.ts` holds every name
 * to a door that exists.
 */
import { DOORS, type Door } from "../manifest/doors.ts";
import type { CustomerView } from "../surface-nav.ts";

export const SCREEN_DOORS: Record<CustomerView, readonly string[]> = {
  // Until slice 1 draws S1, the first page is the shell with nothing yet: it serves no door.
  home: [],
  signin: ["Send code (S6)", "Check code, keep me signed in (S6)", "Age question (S6)"],
};

export const doorNamed = (name: string): Door | undefined => DOORS.find((d) => d.name === name);

/** The changes a screen's doors still wait on; empty when every door is served. */
export function waitsOf(view: CustomerView): string[] {
  const out = new Set<string>();
  for (const name of SCREEN_DOORS[view]) {
    const door = doorNamed(name);
    if (door !== undefined && "waits" in door) for (const w of door.waits) out.add(w);
  }
  return [...out];
}

export function offered(view: CustomerView, source: "sample" | "public"): boolean {
  return source === "sample" || waitsOf(view).length === 0;
}
