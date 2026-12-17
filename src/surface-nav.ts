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
export type StaffView =
  | "today"
  // T16: the office, finance, the head, memberships and set-up (O1–O11).
  | "programmes" | "timetable" | "admissions" | "instructors" | "reportcards" | "fees" | "earnings" | "memberships" | "reports" | "settings" | "setup";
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
  /*
   * T16's screens (O1–O11), in the comps' menu order: Office, Money, Reports, Settings; set-up is reached from Settings.
   * `requires` is a right only the roles whose menu has the screen hold (`staff/nav.test.ts`), so Adminium's sidebar
   * offers each row to them alone. Earnings has none: the instructor, finance and the head share no right only they
   * hold (DT16-6), so the screen itself says who may open it.
   */
  { id: "programmes", path: "programmes", view: "programmes", side: "staff", icon: "layers", labelKey: "nav.programmes", requires: "table:@people:update" },
  { id: "timetable", path: "timetable", view: "timetable", side: "staff", icon: "calendar-days", labelKey: "staffnav.timetable", requires: "table:@people:update" },
  { id: "admissions", path: "admissions", view: "admissions", side: "staff", icon: "user-plus", labelKey: "staffnav.admissions", requires: "table:@people:update" },
  { id: "instructors", path: "instructors", view: "instructors", side: "staff", icon: "id-card", labelKey: "staffnav.instructors", requires: "table:@people:update" },
  { id: "reportcards", path: "report-cards", view: "reportcards", side: "staff", icon: "file-text", labelKey: "staffnav.reportcards", requires: "table:@people:update" },
  { id: "fees", path: "fees", view: "fees", side: "staff", icon: "receipt", labelKey: "staffnav.fees", requires: "table:@payments:update" },
  { id: "earnings", path: "earnings", view: "earnings", side: "staff", icon: "hand-coins", labelKey: "staffnav.earnings" },
  { id: "memberships", path: "memberships", view: "memberships", side: "staff", icon: "repeat", labelKey: "staffnav.memberships", requires: "table:@payments:update" },
  { id: "reports", path: "reports", view: "reports", side: "staff", icon: "chart-column", labelKey: "staffnav.reports", requires: "table:@applications:read" },
  { id: "settings", path: "settings", view: "settings", side: "staff", icon: "settings", labelKey: "staffnav.schoolSettings", requires: "table:@settings:update" },
  { id: "setup", path: "set-up", view: "setup", side: "staff", icon: "school", labelKey: "setup.title", requires: "table:@settings:update" },
] as const satisfies readonly Entry[];
