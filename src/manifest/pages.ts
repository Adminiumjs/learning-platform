/**
 * The Learning Platform section in the dashboard: its pages and their forms.
 *
 * Staff menus group by job (plan 92 §6): Teach, Content, Office, Money,
 * Reports, Settings. These are the dashboard's pages over the tables; the
 * app's own screens (S, G, E, O) are its staff and customer sides (T14–T16). Forms are v2 documents with no section headings (a
 * heading is one untranslated string; every field carries its column's label
 * in all eight languages).
 */
import { l, titles } from "./labels.ts";

export const NAV_GROUPS = [
  { key: "teach", label: l("Teach"), order: 1 },
  { key: "content", label: l("Content"), order: 2 },
  { key: "office", label: l("Office"), order: 3 },
  { key: "money", label: l("Money"), order: 4 },
  { key: "reports", label: l("Reports"), order: 5 },
  { key: "setup", label: l("Settings"), order: 6 },
];

type Field = Record<string, unknown>;
const f = (column: string, more: Field = {}): Field => ({ column, ...more });
const title = (column: string): Field => ({ column, control: "title", span: 2 });
const wide = (column: string, control = "textarea"): Field => ({ column, control, span: 2 });
const toggle = (column: string): Field => ({ column, control: "toggle-row" });
const form = (...sections: Field[][]) => ({
  form: { v: 2, sections: sections.map((fields, i) => ({ id: `s${String(i + 1)}`, fields })) },
});

interface PageSpec {
  ref: string;
  template: string;
  title: string;
  group: string;
  icon: string;
  order: number;
  table?: string;
  module?: string;
  config: Record<string, unknown>;
}

/** A page over one table, with a one-section form of its key fields. */
function page(
  ref: string,
  title: string,
  group: string,
  icon: string,
  order: number,
  tableRef: string,
  fields: Field[],
  more: Partial<PageSpec> = {},
): PageSpec {
  return { ref: `lp-${ref}`, template: "page-crud", title, group, icon, order, table: tableRef, config: form(fields), ...more };
}
const ref = (column: string) => f(column, { control: "reference" });
const sel = (column: string) => f(column, { control: "select" });
const when = (column: string) => f(column, { control: "datetime" });
const day = (column: string) => f(column, { control: "date" });
const num = (column: string) => f(column, { control: "number" });
const cash = (column: string) => f(column, { control: "currency" });

const SPECS: PageSpec[] = [
  // ── teach ──────────────────────────────────────────────────────────────────
  page("courses", "Courses", "teach", "book-open", 1, "courses", [title("title"), f("subtitle"), sel("kind"), sel("state"), ref("instructor_id"), toggle("open"), toggle("free_signup"), toggle("credit_able"), num("drip_days"), toggle("certificate_needs_check"), wide("description")], { template: "page-master-detail" }),
  page("classes", "Classes", "teach", "users", 2, "classes", [title("name"), ref("course_id"), ref("term_id"), ref("year_level_id"), f("room"), f("meeting_link"), num("places"), toggle("recorded"), sel("state")]),
  page("sessions", "Live sessions", "teach", "video", 3, "sessions", [ref("class_id"), ref("course_id"), num("n"), when("starts_at"), when("ends_at"), f("meeting_link"), toggle("recorded"), sel("state")], {
    template: "page-calendar",
    config: { ...form([ref("class_id"), ref("course_id"), num("n"), when("starts_at"), when("ends_at"), f("meeting_link"), toggle("recorded"), sel("state")]), calendar: { start: "starts_at", title: "class_id.name", category: "class_id" } },
  }),
  page("assignments", "Work and quizzes", "teach", "clipboard-list", 4, "assignments", [title("title"), ref("course_id"), ref("lesson_id"), sel("kind"), when("opens_at"), when("due_at"), num("attempts"), num("minutes"), sel("reveal"), wide("instructions")]),
  page("submissions", "Handed in", "teach", "inbox", 5, "submissions", [ref("assignment_id"), ref("person_id"), sel("state"), when("handed_in_at"), toggle("late")]),
  page("grades", "Gradebook", "teach", "graduation-cap", 6, "grades", [ref("grade_item_id"), ref("person_id"), num("mark"), toggle("released"), wide("comment")]),
  page("attendance", "Attendance", "teach", "check-square", 7, "attendance", [ref("session_id"), ref("person_id"), sel("mark"), sel("by")]),
  page("posts", "Questions", "teach", "message-circle", 8, "posts", [ref("course_id"), ref("lesson_id"), ref("person_id"), toggle("hidden"), wide("body")]),
  page("reports", "Reported posts", "teach", "flag", 9, "reports", [ref("post_id"), sel("reason"), sel("state"), wide("note", "text")]),
  // ── content ────────────────────────────────────────────────────────────────
  page("lessons", "Lessons", "content", "file-text", 1, "lessons", [title("title"), ref("course_id"), ref("module_id"), sel("kind"), num("position"), num("minutes"), when("opens_at"), toggle("preview"), toggle("needs_check"), wide("body")]),
  page("modules", "Modules", "content", "layers", 2, "modules", [title("title"), ref("course_id"), num("position"), wide("summary")]),
  page("offers", "Offers", "content", "tag", 3, "offers", [title("title"), ref("course_id"), toggle("bundle"), sel("kind"), cash("price"), num("parts"), cash("part_price"), when("on_sale_from"), when("on_sale_until"), sel("state"), toggle("seats")]),
  page("programmes", "Programmes", "content", "route", 4, "programmes", [title("title"), sel("kind"), sel("state"), toggle("applications_on"), wide("description")]),
  // ── office ─────────────────────────────────────────────────────────────────
  {
    ref: "lp-people",
    template: "page-master-detail",
    title: "People",
    group: "office",
    icon: "users-round",
    order: 1,
    table: "people",
    config: form(
      [title("name"), f("email", { control: "email" }), f("language"), sel("state")],
      [toggle("age_confirmed"), toggle("too_young"), day("birth_date"), toggle("minor"), f("certificate_name", { control: "segmented" })],
      [wide("note")],
    ),
  },
  page("enrolments", "Enrolments", "office", "user-check", 2, "enrolments", [ref("person_id"), ref("course_id"), ref("class_id"), sel("way"), when("starts_at"), when("ends_at"), sel("state")]),
  page("applications", "Applications", "office", "file-input", 3, "applications", [ref("person_id"), ref("programme_id"), ref("term_id"), sel("state")]),
  page("guardians", "Guardian links", "office", "shield", 4, "guardian_links", [ref("guardian_id"), ref("student_id"), sel("state"), sel("started_by"), when("guardian_proved_at"), when("student_accepted_at"), when("office_confirmed_at"), f("office_check"), when("invite_ends_at")], { module: "school" }),
  page("terms", "Terms", "office", "calendar-range", 5, "terms", [title("name"), f("school_year"), day("starts_on"), day("ends_on")]),
  page("timetable", "Timetable", "office", "table", 6, "timetable_slots", [ref("class_id"), sel("weekday"), f("starts"), f("ends"), f("room")]),
  page("absences", "Absence notes", "office", "calendar-x", 7, "absence_notes", [ref("person_id"), ref("guardian_id"), day("from_on"), day("to_on"), sel("reason"), f("note")], { module: "school" }),
  page("report-cards", "Report cards", "office", "scroll-text", 8, "report_cards", [title("title"), ref("person_id"), ref("class_id"), ref("term_id"), sel("scale"), sel("state"), day("due_on"), f("outcome"), wide("comment")], { module: "school" }),
  page("seats", "Company seats", "office", "building-2", 9, "seats", [title("company"), ref("buyer_id"), ref("offer_id"), num("count"), f("vat_number"), sel("state")]),
  page("waiting-list", "Waiting list", "office", "list-ordered", 10, "waiting_list", [ref("course_id"), ref("class_id"), ref("person_id"), sel("state"), when("offer_ends_at")]),
  // ── money ──────────────────────────────────────────────────────────────────
  page("purchases", "Purchases", "money", "shopping-bag", 1, "purchases", [f("ref"), ref("buyer_id"), ref("learner_id"), ref("offer_id"), sel("kind"), cash("price"), sel("state")]),
  page("payments", "Payments", "money", "credit-card", 2, "payments", [ref("purchase_id"), cash("amount"), sel("method"), when("paid_at"), f("payment_ref")]),
  page("withdrawals", "Withdrawals", "money", "undo-2", 3, "withdrawals", [ref("purchase_id"), ref("person_id"), when("received_at"), when("refund_by"), sel("kind"), cash("kept"), cash("refund"), sel("state")]),
  page("withdrawal-notices", "Withdrawals sent by form", "money", "file-pen", 4, "withdrawal_notices", [f("name"), f("order_ref"), f("email", { control: "email" }), when("received_at"), ref("order_id"), toggle("checked"), wide("staff_note", "text")]),
  page("affiliates", "Affiliates", "money", "link", 5, "affiliates", [ref("person_id"), f("code"), sel("state"), num("rate")]),
  // Memberships (O10): what a plan opens, and the members Adminium keeps in step.
  page("membership-plans", "Membership plans", "money", "badge-percent", 6, "membership_plans", [title("name"), cash("price"), sel("period"), num("period_count"), sel("covers"), num("credits"), sel("content_kind"), num("trial_days"), toggle("active")]),
  page("memberships", "Members", "money", "users-round", 7, "memberships", [f("email"), ref("person_id"), ref("plan_id"), sel("status"), day("paid_through"), when("renews_at"), sel("way"), wide("staff_note")]),
  // ── reports ────────────────────────────────────────────────────────────────
  page("outbox", "E-mails", "reports", "mail", 1, "outbox", [sel("kind"), ref("person_id"), f("to_address"), sel("status"), when("due_at"), when("sent_at"), f("error")]),
  // ── settings ───────────────────────────────────────────────────────────────
  page("staff", "Staff", "setup", "id-card", 1, "staff", [title("name"), f("email", { control: "email" }), sel("kind"), toggle("active"), wide("bio")]),
  page("settings", "School settings", "setup", "settings", 2, "settings", [title("school_name"), f("address"), f("country"), f("email"), f("zone"), num("minimum_age"), num("age_of_majority"), num("keep_years")]),
];

export function pages(): unknown[] {
  return SPECS.map((spec) => ({
    ref: spec.ref,
    template: spec.template,
    title: { key: `mft.${spec.ref.replaceAll("-", ".")}`, fallback: spec.title },
    titles: titles(spec.title),
    nav: { group: spec.group, icon: spec.icon, order: spec.order },
    ...(spec.module === undefined ? {} : { module: spec.module }),
    ...(spec.table === undefined ? {} : { bindings: { rows: spec.table } }),
    config: spec.config,
  }));
}

/** Every page's ref, in order (the roles grant them by name). */
export const PAGE_REFS = SPECS.map((spec) => spec.ref);
