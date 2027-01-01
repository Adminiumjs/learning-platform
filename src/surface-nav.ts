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
import type { SurfaceNavEntry, SurfaceParamEntry } from "@adminiumjs/app-kit/url";

import type { MessageKey } from "./i18n/messages.ts";

/** The `/apps/<key>/` segment: the manifest's key. */
export const APP_KEY = "learning-platform";

/** The sidebar section's heading when the staff side sits inside Adminium. */
export const APP_LABEL_KEY: MessageKey = "app.name";

/** The customer side's views. Each slice of T14 adds its screens' views. */
export type CustomerView = "home" | "signin" | "seat" | "course" | "compare" | "programmes" | "saved" | "membership" | "enrol" | "day" | "learning" | "schedule" | "live" | "lesson" | "class" | "rooms" | "messages" | "work" | "assignment" | "peer" | "quiz" | "grades" | "report" | "check" | "account" | "money" | "team" | "referrals" | "students" | "student" | "week" | "invite" | "legal" | "help" | "withdraw" | "cancel";
/** The staff side's views: T15 and T16 add theirs. */
export type StaffView =
  | "today"
  // T16: the office, finance, the head, memberships and set-up (O1–O11).
  | "programmes" | "timetable" | "admissions" | "instructors" | "reportcards" | "fees" | "earnings" | "memberships" | "reports" | "settings" | "setup"
  // O12: the withdrawals sent by the form that needs no sign-in.
  | "notices"
  // T18: the extras' own screens (E14, E15), built ahead of T15's other teacher screens.
  | "gradebook" | "certificates"
  // T15a: the teachers' content screens (E1–E5, E7). E3–E5 and E7 are reached with an id (`SURFACE_PARAMS`).
  | "courses" | "outline" | "lessonedit" | "quizedit" | "liveclass"
  // T15b: classes and people (E6 with E11 and E12 inside, E8, E9, E13, E16 with E10 inside).
  // (Messages is `inbox`: the customer side owns the view `messages`.)
  | "classes" | "grading" | "discussion" | "attendance" | "inbox";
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
  // The catalogue (slice 1): S3 and S17; S2 and S18 are reached with a course's id (`SURFACE_PARAMS`).
  { id: "programmes", path: "programmes", view: "programmes", side: "customer", labelKey: "nav.programmes" },
  { id: "saved", path: "saved", view: "saved", side: "customer", labelKey: "saved.title" },
  // Enrol (slice 2): S4; S5 is reached with a course and a way (`SURFACE_PARAMS`).
  { id: "membership", path: "membership", view: "membership", side: "customer", labelKey: "nav.membership" },
  // Today (slice 3): S7 in its three shapes (the view `day`: the staff side owns `today`), My learning, and S15; S16 is reached with a session's id.
  { id: "my-today", path: "today", view: "day", side: "customer", labelKey: "nav.today" },
  { id: "learning", path: "learning", view: "learning", side: "customer", labelKey: "nav.learn" },
  { id: "schedule", path: "schedule", view: "schedule", side: "customer", labelKey: "nav.schedule" },
  // Lesson and talk (slice 4): S9, S10 and S19; S8 is reached with a lesson's id.
  { id: "class", path: "class", view: "class", side: "customer", labelKey: "nav.class" },
  { id: "rooms", path: "rooms", view: "rooms", side: "customer", labelKey: "rooms.title" },
  { id: "messages", path: "messages", view: "messages", side: "customer", labelKey: "nav.messages" },
  // Work (slice 5): the school's Work list; S11, S12 and S13 are reached with an assignment's id.
  { id: "work", path: "work", view: "work", side: "customer", labelKey: "nav.work" },
  // Results (slice 6): S14, and S22 for anyone; a report card's printed page and a QR's check are reached with an id.
  { id: "grades", path: "grades", view: "grades", side: "customer", labelKey: "nav.grades" },
  { id: "check", path: "check", view: "check", side: "customer", labelKey: "check.title" },
  // Account (slice 7): S20, S20m (a tab is `money/<tab>`), S21, S23.
  { id: "account", path: "account", view: "account", side: "customer", labelKey: "menu.account" },
  { id: "money", path: "account/money", view: "money", side: "customer", labelKey: "money.title" },
  { id: "team", path: "account/team", view: "team", side: "customer", labelKey: "menu.team" },
  { id: "referrals", path: "account/referrals", view: "referrals", side: "customer", labelKey: "menu.referrals" },
  // Guardians (slice 8): G1; G2 and F are reached with a student's id, the invitation with its token (`SURFACE_PARAMS`).
  { id: "students", path: "students", view: "students", side: "customer", labelKey: "nav.students" },
  // Shared (slice 9): Help; the legal pages are `legal/<kind>`.
  { id: "help", path: "help", view: "help", side: "customer", labelKey: "help.title" },
  // Withdraw and cancel with no sign-in: linked from the foot of every page (EU: the function stays easy to reach).
  { id: "withdraw", path: "withdraw", view: "withdraw", side: "customer", labelKey: "leave.withdraw" },
  { id: "cancel", path: "cancel", view: "cancel", side: "customer", labelKey: "leave.cancel" },
  // The staff side's first screen (T16 draws it; the manifest's staff route `today`).
  { id: "today", path: "today", view: "today", side: "staff", icon: "house", labelKey: "nav.today" },
  /*
   * T16's screens (O1–O11), in the comps' menu order: Office, Money, Reports, Settings; set-up is reached from Settings.
   * `requires` is a right only the roles whose menu has the screen hold (`staff/nav.test.ts`), so Adminium's sidebar
   * offers each row to them alone. Earnings has none: the instructor, finance and the head share no right only they
   * hold (DT16-6), so the screen itself says who may open it.
   */
  { id: "programmes", path: "programmes", view: "programmes", side: "staff", icon: "layers", labelKey: "nav.programmes", requires: "table:@people:create" },
  { id: "timetable", path: "timetable", view: "timetable", side: "staff", icon: "calendar-days", labelKey: "staffnav.timetable", requires: "table:@people:create" },
  { id: "admissions", path: "admissions", view: "admissions", side: "staff", icon: "user-plus", labelKey: "staffnav.admissions", requires: "table:@people:create" },
  { id: "instructors", path: "instructors", view: "instructors", side: "staff", icon: "id-card", labelKey: "staffnav.instructors", requires: "table:@people:create" },
  { id: "reportcards", path: "report-cards", view: "reportcards", side: "staff", icon: "file-text", labelKey: "staffnav.reportcards", requires: "table:@people:create" },
  { id: "fees", path: "fees", view: "fees", side: "staff", icon: "receipt", labelKey: "staffnav.fees", requires: "table:@payments:update" },
  { id: "earnings", path: "earnings", view: "earnings", side: "staff", icon: "hand-coins", labelKey: "staffnav.earnings" },
  { id: "memberships", path: "memberships", view: "memberships", side: "staff", icon: "repeat", labelKey: "staffnav.memberships", requires: "table:@payments:update" },
  // The office, finance, the head and the owner: a right only they hold.
  { id: "notices", path: "withdrawals", view: "notices", side: "staff", icon: "undo-2", labelKey: "staffnav.notices", requires: "table:@withdrawal_notices:update" },
  { id: "reports", path: "reports", view: "reports", side: "staff", icon: "chart-column", labelKey: "staffnav.reports", requires: "table:@purchases:read" },
  { id: "settings", path: "settings", view: "settings", side: "staff", icon: "settings", labelKey: "staffnav.schoolSettings", requires: "table:@settings:update" },
  /*
   * T18's teacher screens: Teach › Gradebook (E15) and Content › Certificates (E14). Each `requires` a right only the
   * roles whose menu has it hold: the teacher, the head and the owner.
   */
  { id: "gradebook", path: "gradebook", view: "gradebook", side: "staff", icon: "table-2", labelKey: "staffnav.gradebook", requires: "table:@grade_categories:update" },
  { id: "certificates", path: "certificates", view: "certificates", side: "staff", icon: "award", labelKey: "staffnav.certificates", requires: "table:@grade_categories:update" },
  /*
   * T15a: Content › Courses (E2). Its `requires` is a right only the roles whose menu has Courses hold: the teacher, the
   * instructor, the head and the owner (lessons are theirs to write).
   */
  { id: "courses", path: "courses", view: "courses", side: "staff", icon: "book-open", labelKey: "nav.courses", requires: "table:@lessons:update" },
  /*
   * T15b's teacher screens, in the comps' Teach order. Each `requires` a right only the roles whose menu has it hold:
   * Classes (teacher, office, head) a place's update; Grading (teacher, assistant, instructor, head) a mark; Discussion
   * (the same four) a post's update; Messages (teacher, instructor, office, head) a message. Attendance has none: the
   * teacher, the assistant, the office and the head share no right only they hold, so the screen itself says who may
   * open it (as Earnings, DT16-6).
   */
  { id: "classes", path: "classes", view: "classes", side: "staff", icon: "users-round", labelKey: "staffnav.classes", requires: "table:@class_members:update" },
  { id: "grading", path: "grading", view: "grading", side: "staff", icon: "clipboard-check", labelKey: "staffnav.grading", requires: "table:@grades:create" },
  { id: "discussion", path: "discussion", view: "discussion", side: "staff", icon: "messages-square", labelKey: "staffnav.discussion", requires: "table:@posts:update" },
  { id: "attendance", path: "attendance", view: "attendance", side: "staff", icon: "list-checks", labelKey: "staffnav.attendance" },
  { id: "inbox", path: "messages", view: "inbox", side: "staff", icon: "message-square", labelKey: "nav.messages", requires: "table:@conversation_messages:create" },
  { id: "setup", path: "set-up", view: "setup", side: "staff", icon: "school", labelKey: "setup.title", requires: "table:@settings:update" },
] as const satisfies readonly Entry[];

/** A course's id as it stands in a path: the row's id, never a slash. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The screens a path with one parameter reaches: never in a sidebar, never in `surface.json`. */
export const SURFACE_PARAMS = [
  { id: "course", path: "courses", view: "course", side: "customer", rest: ID },
  { id: "compare", path: "compare", view: "compare", side: "customer", rest: ID },
  // S5: `enrol/<course>_<way>`, the way `o<offer>`, `free`, `credit` or `wait` (`src/screens/customer/enrol/route.ts`).
  { id: "enrol", path: "enrol", view: "enrol", side: "customer", rest: ID },
  // An invitation to a company's seat: `seat/<invitation>-<its code>`.
  { id: "seat", path: "seat", view: "seat", side: "customer", rest: ID },
  // S16: `live/<session>`.
  { id: "live", path: "live", view: "live", side: "customer", rest: ID },
  // S8: `lesson/<lesson>`.
  { id: "lesson", path: "lesson", view: "lesson", side: "customer", rest: ID },
  // S11 `assignment/<id>`, S12 `peer/<assignment>`, S13 `quiz/<assignment>`.
  { id: "assignment", path: "assignment", view: "assignment", side: "customer", rest: ID },
  { id: "peer", path: "peer", view: "peer", side: "customer", rest: ID },
  { id: "quiz", path: "quiz", view: "quiz", side: "customer", rest: ID },
  // S14r `report/<id>`; S22 `check/<code>` (a certificate's QR).
  { id: "report", path: "report", view: "report", side: "customer", rest: ID },
  { id: "check-code", path: "check", view: "check", side: "customer", rest: ID },
  { id: "money-tab", path: "account/money", view: "money", side: "customer", rest: ID },
  { id: "student", path: "students", view: "student", side: "customer", rest: ID },
  { id: "week", path: "students/week", view: "week", side: "customer", rest: ID },
  { id: "invite", path: "guardian", view: "invite", side: "customer", rest: ID },
  { id: "legal", path: "legal", view: "legal", side: "customer", rest: ID },
  /*
   * T15a's staff screens with an id: a course's tabs (E2) `courses/<course>`, its outline (E3) `outline/<course>`, a
   * lesson (E4) `lesson-editor/<lesson>`, a quiz's settings (E5) `quiz-settings/<assignment>`, the live panel (E7)
   * `live-class/<session>`.
   */
  { id: "course-tabs", path: "courses", view: "courses", side: "staff", rest: ID },
  { id: "outline", path: "outline", view: "outline", side: "staff", rest: ID },
  { id: "lesson-editor", path: "lesson-editor", view: "lessonedit", side: "staff", rest: ID },
  { id: "quiz-settings", path: "quiz-settings", view: "quizedit", side: "staff", rest: ID },
  { id: "live-class", path: "live-class", view: "liveclass", side: "staff", rest: ID },
  // An affiliate's link (S23): the courses, with the referral's consent line (D).
  { id: "ref", path: "r", view: "home", side: "customer", rest: ID },
] as const satisfies readonly SurfaceParamEntry<View>[];
