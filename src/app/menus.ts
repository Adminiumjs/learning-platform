/**
 * The student's menus by shape (A-shell; plan §9.3), the guardian's and the
 * visitor's, from the comps' `MENUS` (`lib.mjs`). Account is the avatar, top
 * right, on every shape (PN4, DP92-3). An item names the customer view it opens
 * once its slice draws it; until then it has none and is not drawn.
 */
import type { IconName } from "../components/icons.ts";
import type { MessageKey } from "../i18n/messages.ts";
import type { Shape } from "../data/port.ts";
import type { CustomerView } from "../surface-nav.ts";

export interface MenuItem {
  id: string;
  labelKey: MessageKey;
  icon: IconName;
  /** The view it opens; null until its slice (the slice is named beside it). */
  view: CustomerView | null;
}

const item = (id: string, labelKey: MessageKey, icon: IconName, view: CustomerView | null = null): MenuItem => ({ id, labelKey, icon, view });

export type MenuShape = Shape | "visitor" | "guardian";

export const MENUS: Record<MenuShape, readonly MenuItem[]> = {
  creator: [item("learn", "nav.learn", "book-open", "learning") /* S7 */, item("courses", "nav.courses", "layout-grid", "home") /* S1 */, item("account", "nav.account", "user-round", "account") /* S20 */],
  academy: [
    item("today", "nav.today", "house", "day") /* S7b */,
    item("learn", "nav.learn", "book-open", "learning") /* S7 */,
    item("schedule", "nav.schedule", "calendar-days", "schedule") /* S15 */,
    item("class", "nav.class", "users-round", "class") /* S9, S10 */,
    item("grades", "nav.grades", "award", "grades") /* S14 */,
  ],
  school: [
    item("today", "nav.today", "house", "day") /* S7c */,
    item("timetable", "nav.timetable", "calendar-days", "schedule") /* S15 */,
    item("work", "nav.work", "notebook-pen", "work") /* S11, S12, S13 */,
    item("grades", "nav.grades", "award", "grades") /* S14 */,
    item("messages", "nav.messages", "message-square", "messages") /* S19 */,
  ],
  visitor: [item("courses", "nav.courses", "layout-grid", "home") /* S1 */, item("programmes", "nav.programmes", "layers", "programmes") /* S3 */, item("plans", "nav.membership", "repeat", "membership") /* S4 */],
  // G1; Messages opens G2's Messages tab (copies of the student's staff threads); Invoices, S20m's.
  guardian: [item("students", "nav.students", "users-round", "students"), item("messages", "nav.messages", "message-square", "student"), item("invoices", "nav.invoices", "receipt", "money")],
};

/** The avatar's Account menu (A-shell "Avatar menu"), above Sign out everywhere: S20's parts, slice 7. */
export const ACCOUNT_ITEMS: readonly MenuItem[] = [
  item("account", "menu.account", "user-round", "account"),
  item("purchases", "menu.purchases", "receipt", "money"),
  // Only for a learner who bought seats, or who refers people (`Mine.roles`).
  item("team", "menu.team", "users", "team"),
  item("referrals", "menu.referrals", "link", "referrals"),
  item("help", "help.menu", "circle-help", "help"),
];

/** The items to draw: those whose screen exists and is offered here (`all` draws every item, for the gallery). */
export function menuItems(shape: MenuShape, isOffered: (view: CustomerView) => boolean, all = false): MenuItem[] {
  return MENUS[shape].filter((i) => all || (i.view !== null && isOffered(i.view)));
}
