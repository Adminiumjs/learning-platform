/**
 * The staff menus by job (plan 92 §6, the comps' `STAFF_NAV` and `ROLE_NAV`, `designs/plan-92/build/lib.mjs:216–233`):
 * Teach, Content, Office, Money, Reports, Settings, cut by role. Teach and Content are T15's screens (E1–E16); an item
 * whose screen isn't built yet (no staff entry in `SURFACE_NAV`) is left out rather than drawn as a dead link.
 */
import type { MessageKey } from "../i18n/messages.ts";
import { SURFACE_NAV, type StaffView } from "../surface-nav.ts";
import type { StaffIconName } from "./icons.ts";

/** The roles of `roles.ts`, plus the owner (the install's admin, who holds no app role). */
export type StaffRole = "teacher" | "assistant" | "instructor" | "office" | "finance" | "head" | "owner";
export type NavGroup = "teach" | "content" | "office" | "money" | "reports" | "settings";

export interface NavItem {
  /** The comps' item key. */
  key: string;
  label: MessageKey;
  icon: StaffIconName;
}

export const GROUP_LABEL: Record<NavGroup, MessageKey> = {
  teach: "staffnav.teach",
  content: "staffnav.content",
  office: "staffnav.office",
  money: "staffnav.money",
  reports: "staffnav.reports",
  settings: "staffnav.settings",
};

export const STAFF_NAV: Record<NavGroup, NavItem[]> = {
  teach: [
    { key: "today", label: "nav.today", icon: "house" },
    { key: "classes", label: "staffnav.classes", icon: "users-round" },
    { key: "grading", label: "staffnav.grading", icon: "clipboard-check" },
    { key: "discussion", label: "staffnav.discussion", icon: "messages-square" },
    { key: "attendance", label: "staffnav.attendance", icon: "list-checks" },
    { key: "gradebook", label: "staffnav.gradebook", icon: "table-2" },
    // The customer side owns the view `messages`: the staff side's Messages is `inbox`.
    { key: "inbox", label: "nav.messages", icon: "message-square" },
  ],
  content: [
    { key: "courses", label: "nav.courses", icon: "book-open" },
    { key: "certificates", label: "staffnav.certificates", icon: "award" },
  ],
  office: [
    { key: "programmes", label: "nav.programmes", icon: "layers" },
    { key: "timetable", label: "staffnav.timetable", icon: "calendar-days" },
    { key: "admissions", label: "staffnav.admissions", icon: "user-plus" },
    { key: "instructors", label: "staffnav.instructors", icon: "id-card" },
    { key: "reportcards", label: "staffnav.reportcards", icon: "file-text" },
  ],
  money: [
    { key: "fees", label: "staffnav.fees", icon: "receipt" },
    { key: "earnings", label: "staffnav.earnings", icon: "hand-coins" },
    { key: "memberships", label: "staffnav.memberships", icon: "repeat" },
    { key: "notices", label: "staffnav.notices", icon: "undo-2" },
  ],
  reports: [{ key: "reports", label: "staffnav.reports", icon: "chart-column" }],
  settings: [{ key: "settings", label: "staffnav.schoolSettings", icon: "settings" }],
};

const ALL = "*" as const;
/** Which groups each role sees, and within a group which items (`*` every one). */
export const ROLE_NAV: Record<StaffRole, Partial<Record<NavGroup, typeof ALL | string[]>>> = {
  teacher: { teach: ALL, content: ALL },
  assistant: { teach: ["today", "grading", "discussion", "attendance"] },
  instructor: { teach: ["today", "grading", "discussion", "inbox"], content: ["courses"], money: ["earnings"] },
  // T15b (DT15b-2): the office also opens Classes (moves students, offers places) and Messages (O3's conversations).
  // Of Money, the withdrawals sent by form: the office answers people first (O12).
  office: { teach: ["classes", "attendance", "inbox"], office: ALL, money: ["notices"], reports: ALL },
  finance: { money: ALL, reports: ALL },
  head: { teach: ALL, content: ALL, office: ALL, money: ALL, reports: ALL },
  owner: { teach: ALL, content: ALL, office: ALL, money: ALL, reports: ALL, settings: ALL },
};

/**
 * A screen reached with an id opens under its menu item (T15): a person may open it when that item is in their menu,
 * and the menu marks that item as the current one.
 */
export const PARAM_PARENT: Partial<Record<StaffView, StaffView>> = {
  outline: "courses",
  lessonedit: "courses",
  quizedit: "courses",
  liveclass: "today",
};

/** The menu item a screen sits under: itself, or its parent; set-up sits under Settings. */
export const menuViewOf = (view: StaffView): StaffView => (view === "setup" ? "settings" : (PARAM_PARENT[view] ?? view));

const STAFF_VIEWS = new Set<string>(SURFACE_NAV.filter((e) => e.side === "staff").map((e) => e.view));

/** A role's menu: its groups in order, each with the items it may open that are built. */
export function menuFor(role: StaffRole, built: (key: string) => boolean = (key) => STAFF_VIEWS.has(key)): { group: NavGroup; items: NavItem[] }[] {
  const allow = ROLE_NAV[role];
  return (Object.keys(STAFF_NAV) as NavGroup[]).flatMap((group) => {
    const rule = allow[group];
    if (rule === undefined) return [];
    const items = STAFF_NAV[group].filter((i) => (rule === ALL || rule.includes(i.key)) && built(i.key));
    return items.length === 0 ? [] : [{ group, items }];
  });
}

/** The screen a role lands on: its first menu item (Today once T15 draws E1). */
export function landingFor(role: StaffRole): StaffView | null {
  const first = menuFor(role)[0]?.items[0]?.key;
  return (first as StaffView | undefined) ?? null;
}

/** The roles a person holds, from Adminium's slugs (`learning-platform-office` → `office`); the owner holds none. */
export function roleOf(slugs: readonly string[], prefix: string, ownsSettings: boolean): StaffRole | null {
  const order: StaffRole[] = ["head", "office", "finance", "teacher", "instructor", "assistant"];
  const held = new Set(slugs.filter((s) => s.startsWith(`${prefix}-`)).map((s) => s.slice(prefix.length + 1)));
  if (ownsSettings && held.size === 0) return "owner";
  return order.find((r) => held.has(r)) ?? null;
}

/** Each of T16's screens (`STAFF_SCREENS`, O1–O12) by the view that draws it. */
export const VIEW_OF_SCREEN = {
  O1: "programmes",
  O2: "timetable",
  O3: "admissions",
  O4: "instructors",
  O5: "fees",
  O6: "earnings",
  O7: "reportcards",
  O8: "reports",
  O9: "settings",
  O10: "memberships",
  O11: "setup",
  O12: "notices",
  // T15a
  E1: "today",
  E2: "courses",
  E3: "outline",
  E4: "lessonedit",
  E5: "quizedit",
  E7: "liveclass",
} as const satisfies Record<string, StaffView>;
