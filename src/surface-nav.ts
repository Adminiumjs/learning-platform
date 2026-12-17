/**
 * The app's screens as data: the one list the builds and the runtime read
 * (`App.tsx` renders by view, the kit's URL sync maps paths, `surface.json`
 * offers the staff rows in Adminium's sidebar).
 *
 * Each side adds its own views and never reorders the other's: the customer
 * side is T14's (`src/screens/customer/`), the staff side T15's and T16's
 * (`src/screens/staff/`). Order is the sidebar's order. Icons are lucide NAMES:
 * the Vite config reads this module.
 */
import type { SurfaceNavEntry } from "@adminiumjs/app-kit/url";

import type { MessageKey } from "./i18n/messages.ts";

/** The `/apps/<key>/` segment: the manifest's key. */
export const APP_KEY = "learning-platform";

/** The sidebar section's heading when the staff side sits inside Adminium. */
export const APP_LABEL_KEY: MessageKey = "app.name";

/** The customer side's views. Each slice of T14 adds its screens' views. */
export type CustomerView = "home" | "signin";
/** The staff side's views: T15 and T16 add theirs. */
export type StaffView = "today";
export type View = CustomerView | StaffView;

type Entry = SurfaceNavEntry<View> & { labelKey: MessageKey };

export const SURFACE_NAV = [
  /*
   * The customer side's first page takes the EMPTY path: a school's own domain
   * serves it at `/`, and the courses are what a visitor came for. Until slice 1
   * draws S1 it is the shell with nothing yet.
   */
  { id: "home", path: "", view: "home", side: "customer", labelKey: "nav.courses" },
  { id: "signin", path: "sign-in", view: "signin", side: "customer", labelKey: "signin.title" },
  // Adminium's sign-in link lands at `<surface>/c#<token>`: the sign-in, which opens it (read before the URL sync starts).
  { id: "signin-link", path: "c", view: "signin", side: "customer", labelKey: "signin.title" },
  // The staff side's first screen (T16 draws it; the manifest's staff route `today`).
  { id: "today", path: "today", view: "today", side: "staff", icon: "house", labelKey: "nav.today" },
] as const satisfies readonly Entry[];
