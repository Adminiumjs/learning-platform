/**
 * The school's staff roles (plan 92 §6), enforced by Adminium on every read and
 * write. The owner is the install's admin and needs no role.
 *
 *   teacher     their own courses and classes: content, work, grades,
 *               attendance, questions, releases; reads their students;
 *   instructor  an open-teaching instructor (D50): their own courses through
 *               review; students as names only (no e-mail, no export); an
 *               edit after approval sends the course back to review;
 *   assistant   grades, answers and takes attendance in their classes;
 *   office      people, guardian links, applications, enrolments, terms,
 *               timetable, absence notes, report cards, seats, outside
 *               payments (D4);
 *   finance     purchases, payments, withdrawals, refunds, share rules,
 *               affiliates and referrals;
 *   head        everything but the settings and the staff.
 *
 * A teacher's and an assistant's reach is their own rows (`belongs.ts`): a
 * course they are listed on, a class they teach.
 *
 * Q24 A (a second factor for every role that reaches minors or money, which is
 * every role here): Adminium has an install-wide "require a second factor"
 * (`auth.require2fa`), not a per-role one. Until the engine has one by role (LA23),
 * the set-up (O11) turns the install-wide one on.
 */
import { WITHDRAWAL_STAFF_WRITABLE } from "@adminiumjs/legal-kit/manifest";

import { CLASS_ROWS, COURSE_ROWS, PERSON_ROWS, REPORT_ROWS, TALK_ROWS } from "./belongs.ts";
import { PAGE_REFS } from "./pages.ts";
import { BILLING_WRITTEN } from "./tables/people.ts";
import { TABLES } from "./tables.ts";

const read = (table: string) => `table:@${table}:read`;
const grant = (table: string, ...actions: string[]) => actions.map((action) => `table:@${table}:${action}`);
const view = (page: string) => `page:@${page}:view`;
const pii = (table: string) => `table:@${table}:read_pii`;
/** The Forms add-on's page (`roles.addOnPages`): given while Forms is here for the app. */
const FORMS_PAGE = "page:@forms:view";
const pages = (...refs: string[]) => refs.map((ref) => view(`lp-${ref}`));

/** What the school's pages write when somebody makes an account: nobody's to read, and kept a week. */
const DOOR_TABLES = ["sign_ups", "first_visits"];
/**
 * Every table but a learner's own lesson notes (`notes`): theirs alone, no staff role reads or writes them (T19b A8).
 */
const EVERY_TABLE = TABLES.map((t) => t.ref).filter((t) => t !== "notes" && !DOOR_TABLES.includes(t));
/**
 * A learner's schoolwork and their family's and pastoral records: the teaching side's and the office's, never finance's
 * (T19b A8). Finance reads the money, the memberships, the people it bills, the catalogue, the staff and the school's
 * shape (O8's terms, classes and sessions).
 */
const SCHOOLWORK = new Set([
  "guardian_links",
  "attempts",
  "submissions",
  "peer_assignments",
  "peer_reviews",
  "grade_categories",
  "grade_items",
  "grades",
  "extensions",
  "attendance",
  "absence_notes",
  "applications",
  "report_cards",
  "report_card_lines",
  "progress",
  // Each lesson a member completed, by month (LA56): finance reads only the course month's count.
  "lesson_months",
  "year_moves",
  "rooms",
  "room_members",
  "posts",
  "reports",
  "report_decisions",
  "conversations",
  "conversation_messages",
  "reviews_seen",
]);
/** What a teacher and an assistant read of a colleague: who they are, never how they are paid or reached (T19b A5). */
const STAFF_SEEN = { readable: ["id", "name", "kind", "active", "bio", "photo", "user_id"] };
/**
 * A course's content while the school has not approved it (D50, T19b A6): an open-teaching instructor changes, adds
 * to and takes away from a course in draft or in review; once published, sending it back to review is the head's.
 */
const BEFORE_APPROVAL = ["draft", "review"];
/** The content tables an instructor writes, each carrying its course's state (`course_state`, a followed copy). */
const INSTRUCTOR_CONTENT = ["modules", "lessons", "lesson_media", "lesson_prerequisites", "rubrics", "assignments"];
const ownBeforeApproval = { reach: "own", while: { column: "course_state", in: BEFORE_APPROVAL } };
/** A staff member's own rows: those of a course or a class they are listed on. */
const own = { reach: "own" };

/**
 * The role's limits, with `rows: own` on every table of `ownTables` for each
 * action the role is granted there (a limit on an action it lacks is refused).
 */
function withOwnRows(permissions: string[], ownTables: string[], limits: Record<string, Record<string, unknown>> = {}) {
  const out: Record<string, Record<string, unknown>> = { ...limits };
  for (const t of ownTables) {
    const rows = Object.fromEntries(["read", "update", "delete"].filter((a) => permissions.includes(`table:@${t}:${a}`)).map((a) => [a, own]));
    if (Object.keys(rows).length > 0) out[t] = { ...out[t], rows };
  }
  return out;
}

/** What every teaching role reads to find its way: the school, its people's names, its structure. */
const TEACHING_READS = ["settings", "staff", "people", "terms", "term_breaks", "year_levels", "programmes", "programme_courses", "course_staff", "class_staff", "courses", "classes"];

/** A teacher writes the content and the work of their own courses and classes. */
const TEACHER_WRITES = [
  "modules",
  "lessons",
  "lesson_media",
  "lesson_prerequisites",
  "rubrics",
  "assignments",
  "grade_categories",
  "grade_items",
  "grades",
  "extensions",
  "class_releases",
  "sessions",
  "recordings",
  "attendance",
  "posts",
  "rooms",
  "room_members",
  "announcements",
  "peer_assignments",
  "report_card_lines",
  "report_cards",
];
/** What a teacher reads of their students' work. */
const TEACHER_READS = ["enrolments", "progress", "attempts", "submissions", "peer_reviews", "class_members", "reports", "reviews_seen", "timetable_slots", "timetable_changes", "absence_notes", "offers", "offer_courses", "certificates",
  // T15b: E6's waiting list (read only: the office offers places), E12's guardians and year moves.
  "waiting_list", "guardian_links", "year_moves"];
/**
 * The people a teacher or an assistant reads (T19b A4, LA47): their own students only, by name, never the office's note,
 * a birth date or an address.
 */
const PEOPLE_SEEN = { readable: ["id", "created_at", "name", "language", "minor", "state", "certificate_name"] };

const OFFICE_WRITES = [
  "people",
  "guardian_links",
  "applications",
  "enrolments",
  "programmes",
  "programme_courses",
  "year_levels",
  "terms",
  "term_breaks",
  "classes",
  "class_members",
  "class_staff",
  "course_staff",
  "timetable_slots",
  "timetable_changes",
  "absence_notes",
  "report_cards",
  "report_card_lines",
  "year_moves",
  "seats",
  "seat_holders",
  "waiting_list",
  "certificates",
  "consents",
  "conversations",
  "conversation_messages",
  "announcements",
];
const FINANCE_WRITES = ["staff_payees", "purchases", "payments", "withdrawals", "referrals", "affiliates", "membership_plans", "plan_courses", "fee_invoices", "fee_invoice_lines", "fee_invoice_payments", "fee_credit_notes"];
/**
 * A membership and its periods are Adminium's (`memberships.ts`): staff write
 * a note on a member and nothing else of either table, and do the front
 * desk's work through the actions `memberships:@:manage` gives.
 */
const MEMBER_TABLES = ["memberships", "membership_periods"];
/** Written by Adminium alone (LA21): no role creates, changes or deletes a dated money event. */
const ENGINE_ONLY = ["money_events"];
export const MEMBER_LIMITS = { memberships: { writable: ["staff_note"] } };
/**
 * A withdrawal sent by the form is the sender's word: the office, finance and the head read it with its address, link the
 * purchase it means, note what was done and tick it off. Nobody writes one, changes what was typed, or deletes one.
 */
const NOTICES = "withdrawal_notices";
const NOTICE_WORK = [...grant(NOTICES, "update"), pii(NOTICES)];
const NOTICE_LIMITS = { [NOTICES]: { writable: [...WITHDRAWAL_STAFF_WRITABLE] } };
/**
 * The source door (LA1, D43): only a role holding it creates a row a course's gate reads (an enrolment, a class place,
 * a seat, an accepted application) or moves a column the gate reads. The office and the head enrol; teachers,
 * assistants, instructors and finance never do.
 */
export const HOLDS_ENROL = "holds:@:enrol";
/**
 * An invoice's e-mails, for finance: one that failed is sent again to the address it was written to (to another, only
 * through the invoice's `mail_again_at`: Adminium then takes the buyer's own), and a reminder that waits is approved or skipped. No other message, and nothing else of these: what a message says, whom it is about
 * and whether it went are Adminium's.
 */
const INVOICE_MAILS = ["invoice-sent", "invoice-rung-1", "invoice-rung-2", "invoice-rung-3", "payment-receipt"];
const MAIL_LIMITS = {
  outbox: {
    writable: ["status"],
    writableValues: { status: ["queued", "skipped"] },
    writableFrom: { status: ["failed", "held"], kind: INVOICE_MAILS },
  },
};
const MEMBER_WORK = ["memberships:@:manage", ...grant("memberships", "update")];
/** Nobody deletes the money, the outbox or a certificate: they are voided, ended or revoked. */
const NEVER_DELETED = new Set(["purchases", "payments", "withdrawals", "outbox", "certificates", "referrals", "membership_plans", "fee_invoices", "fee_invoice_payments", "fee_credit_notes", "invitations"]);
const writes = (tables: string[]) => tables.flatMap((t) => grant(t, "create", "update", ...(NEVER_DELETED.has(t) ? [] : ["delete"])));

/** The students' contact details a role works with: the office and finance write to people; teachers read names only. */
const CONTACT_PII = ["people", "seat_holders", "outbox"];

const TEACHER_PERMISSIONS = [
  "app:@:staff",
  ...TEACHING_READS.map(read),
  ...TEACHER_READS.map(read),
  ...TEACHER_WRITES.flatMap((t) => [read(t), ...grant(t, "create", "update", "delete")]),
  ...grant("submissions", "update"),
  ...grant("attempts", "update"),
  ...grant("reports", "update"),
  // E14 (T18): a teacher revokes a certificate of their own course, with a reason.
  ...grant("certificates", "update"),
  // And gives one by hand, on their own course: a yes on the student's enrolment, nothing else of it.
  ...grant("enrolments", "update"),
  // T15b: E6 sets a student's extra time on their own class's place; E13 marks an absence note seen; E16 writes to a
  // student or a guardian about their own course (the conversation and its messages).
  ...grant("class_members", "update"),
  ...grant("absence_notes", "update"),
  ...["conversations", "conversation_messages"].flatMap((t) => [read(t), ...grant(t, "create", "update")]),
  ...grant("report_decisions", "read", "create"),
  ...grant("courses", "update"),
  // E5 (T15a): a teacher sets a student's extra time in their own classes (the quiz door reads it).
  ...grant("class_members", "update"),
  ...pages("courses", "classes", "sessions", "assignments", "submissions", "grades", "attendance", "posts", "reports", "lessons", "modules"),
  // E5 (T15a): the quiz's questions and key are written in the Forms add-on's page (CR-FORMS-3), shown while Forms is here.
  FORMS_PAGE,
];

const INSTRUCTOR_OWN = ["staff_payees", "modules", "lessons", "lesson_media", "lesson_prerequisites", "rubrics", "assignments", "posts", "enrolments", "progress", "courses", "conversations", "conversation_messages", "attempts", "submissions", "grade_items", "grades", "peer_reviews"];
const INSTRUCTOR_PERMISSIONS = [
  "app:@:staff",
  ...["settings", "courses", "course_staff", "enrolments", "progress", "staff_payees"].map(read),
  ...["modules", "lessons", "lesson_media", "lesson_prerequisites", "rubrics", "assignments", "posts"].flatMap((t) => [read(t), ...grant(t, "create", "update", "delete")]),
  /*
   * T15b: E8, E9 and E16 on the instructor's own course: they mark its work, and answer its questions and messages.
   * They read no people (D50): each student is named by the short name the row keeps (`student_name`, LA39).
   */
  ...["conversations", "conversation_messages", "grades"].flatMap((t) => [read(t), ...grant(t, "create", "update")]),
  ...["attempts", "submissions", "grade_items", "peer_reviews"].map(read),
  ...grant("submissions", "update"),
  ...grant("courses", "update"),
  ...pages("courses", "lessons", "modules", "assignments", "posts"),
  FORMS_PAGE,
];

const ASSISTANT_PERMISSIONS = [
  "app:@:staff",
  ...TEACHING_READS.map(read),
  ...["enrolments", "progress", "attempts", "submissions", "class_members", "sessions", "assignments", "grade_items", "lessons", "modules"].map(read),
  ...["grades", "attendance", "posts"].flatMap((t) => [read(t), ...grant(t, "create", "update")]),
  ...grant("submissions", "update"),
  ...pages("classes", "sessions", "submissions", "grades", "attendance", "posts"),
];

/**
 * The Earnings add-on's tables (D48), read through the app's roles while Earnings is here for the app: finance and the
 * head read every payee's, the office the share rules (O4), an instructor only their own, through the staff row they
 * sign in as (`staff_payees`, the link of their staff row to their payee). Earnings lets an app's role read and nothing more: a statement, a payout, a correction
 * and a share rule are written by whoever holds Earnings' own "Earnings · finance" role (O6, O4).
 */
const EARNINGS_TABLES = ["payees", "rules", "lines", "statements", "payouts", "corrections"] as const;
const earningsRead = (tables: readonly string[]) => tables.map((table) => ({ addOn: "earnings", table, actions: ["read"] }));
const EARNINGS_OWN = [
  { addOn: "earnings", table: "payees", actions: ["read"], limit: { rows: { read: { reach: "own", host: { table: "staff_payees", column: "payee_id" } } } } },
  ...EARNINGS_TABLES.filter((t) => t !== "payees").map((table) => ({
    addOn: "earnings",
    table,
    actions: ["read"],
    limit: { rows: { read: { reach: "own", host: { table: "staff_payees", column: "payee_id", via: "payee_id" } } } },
  })),
];

/** A teacher's reach into Forms: through the assignments of their own courses that link a form (`host`). */
const QUIZ_HOST = { table: "assignments", column: "form_id" };
// A teacher reads and edits the quizzes of their own courses' assignments in Forms' builder (Forms 1.0.53: the
// builder's columns), and a quiz they made that nothing links yet (its maker's reach). Making one is Forms' own
// manager role's, held beside this one.
const FORMS_QUIZZES = [
  { addOn: "forms", table: "forms", actions: ["read", "update"], limit: { rows: { read: { reach: "own", host: QUIZ_HOST }, update: { reach: "own", host: QUIZ_HOST } } } },
  { addOn: "forms", table: "answers", actions: ["read"], limit: { rows: { read: { reach: "own", host: { ...QUIZ_HOST, via: "form_id" } } } } },
];

const WRITTEN_ROLES = [
  {
    key: "teacher",
    // Every staff role signs in with a second factor (Q24, LA23): Adminium sends the person to enrol one.
    secondFactor: true,
    name: "Teacher",
    modules: ["creator", "academy", "school"],
    permissions: TEACHER_PERMISSIONS,
    limits: withOwnRows(TEACHER_PERMISSIONS, [...COURSE_ROWS, ...CLASS_ROWS, ...TALK_ROWS, ...REPORT_ROWS, ...PERSON_ROWS, "courses", "classes", "reports", "certificates"], {
      staff: STAFF_SEEN,
      people: PEOPLE_SEEN,
      // E5 (T15a), E6 (T15b): a student's extra time is all a teacher writes on a class place; the place is the office's (D43).
      class_members: { writable: ["extra_time"] },
      // E13 (T15b): a teacher marks a note seen; the note is the student's or the guardian's.
      absence_notes: { writable: ["seen_by", "seen_at"] },
      // A teacher marks handed-in work and moves it along; the student's text and files stay the student's.
      submissions: { writable: ["state"], writableValues: { state: ["returned", "graded"] } },
      // The score is the engine's (LA5): a teacher only voids an attempt.
      attempts: { writable: ["state"], writableValues: { state: ["void"] } },
      // A teacher decides a report about a post in their course (D18).
      reports: { writable: ["state"] },
      // A course's own settings; whether it is published is the head's: a teacher sends a draft for review (E2, T15a).
      courses: {
        writable: ["subtitle", "description", "cover", "level", "subject", "icon", "drip_days", "certificate_needs_check", "certificate_on", "certificate_months", "places", "waiting_list_on", "reviews_on", "records_sessions", "state"],
        writableValues: { state: ["draft", "review"] },
      },
      // A teacher revokes a certificate and corrects the name on it, and writes nothing else of it (E14s).
      certificates: { writable: ["full_name", "revoked_at", "revoked_reason", "revoked_by"] },
      enrolments: { writable: ["certify_asked"], writableValues: { certify_asked: [true] } },
    }),
    // E5's quizzes in Forms (LA4): a teacher reads the quizzes of their own courses' assignments, and the answers to them.
    tables: FORMS_QUIZZES,
  },
  {
    key: "instructor",
    secondFactor: true,
    name: "Open-teaching instructor",
    modules: ["creator"],
    permissions: INSTRUCTOR_PERMISSIONS,
    tables: EARNINGS_OWN,
    limits: {
      ...withOwnRows(INSTRUCTOR_PERMISSIONS, INSTRUCTOR_OWN, {
        // An instructor sends a course to review and back to draft; publishing is the school's (D50). A published
        // course is not theirs to change (T19b A6): the head sends it back to review first.
        courses: {
          writable: ["title", "subtitle", "description", "cover", "level", "subject", "icon", "state"],
          writableValues: { state: BEFORE_APPROVAL },
          writableFrom: { state: BEFORE_APPROVAL },
        },
        // E8 (T15b): an instructor marks handed-in work and moves it along, as a teacher does.
        submissions: { writable: ["state"], writableValues: { state: ["returned", "graded"] } },
      }),
      // Its lessons, modules, media, prerequisites, rubrics and work, the same: changed or taken away before approval.
      ...Object.fromEntries(INSTRUCTOR_CONTENT.map((t) => [t, { rows: { read: own, update: ownBeforeApproval, delete: ownBeforeApproval } }])),
    },
  },
  {
    key: "assistant",
    secondFactor: true,
    name: "Assistant",
    modules: ["academy", "school"],
    permissions: ASSISTANT_PERMISSIONS,
    limits: withOwnRows(ASSISTANT_PERMISSIONS, [...COURSE_ROWS, ...CLASS_ROWS, ...PERSON_ROWS, "courses", "classes"], {
      staff: STAFF_SEEN,
      people: PEOPLE_SEEN,
      submissions: { writable: ["state"], writableValues: { state: ["returned", "graded"] } },
    }),
  },
  {
    key: "office",
    secondFactor: true,
    name: "School office",
    modules: ["academy", "school"],
    permissions: [
      "app:@:staff",
      ...EVERY_TABLE.map(read),
      ...writes(OFFICE_WRITES),
      // An outside payment is recorded by the office (D4); a refund is finance's.
      ...grant("payments", "create"),
      // The office enrols, puts students in classes and seats (O3, O1): rows a course's gate reads (D43, LA1's source door).
      HOLDS_ENROL,
      // O3's import (LA11): a file of students, invited, and a file of what each owns.
      ...grant("people", "import"),
      ...grant("invitations", "create", "import"),
      ...grant("enrolments", "import"),
      ...MEMBER_WORK,
      ...NOTICE_WORK,
      ...CONTACT_PII.map(pii),
      ...pages("people", "enrolments", "applications", "guardians", "terms", "timetable", "absences", "report-cards", "seats", "waiting-list", "classes", "sessions", "programmes", "payments", "outbox", "memberships", "withdrawal-notices"),
    ],
    tables: earningsRead(["payees", "rules"]),
    limits: { ...MEMBER_LIMITS, ...NOTICE_LIMITS },
  },
  {
    key: "finance",
    secondFactor: true,
    name: "Finance",
    permissions: [
      "app:@:staff",
      ...EVERY_TABLE.filter((t) => !SCHOOLWORK.has(t)).map(read),
      // Who somebody under age's parents and guardians are: an invoice bills one of them.
      read("guardian_links"),
      ...writes(FINANCE_WRITES),
      ...CONTACT_PII.map(pii),
      // How an instructor or an affiliate is paid (D58).
      pii("staff"),
      // A purchase's payer (the pay page's address): finance records a payment or a refund on it by hand (D4).
      pii("purchases"),
      // Whom an invoice was made out to: the name, address and VAT number it was sent with.
      pii("fee_invoices"),
      // An affiliate's tax details (D58), for the payout.
      pii("affiliates"),
      // A refund given outside of a member's period is recorded on the period (Payments' record-refund, LA55): it
      // needs the period's address and the right to change the record; every column of a period is Adminium's, so the
      // right changes none of them.
      pii("membership_periods"),
      ...grant("membership_periods", "update"),
      "payments:@:refund",
      ...MEMBER_WORK,
      // The month's close (O6, LA56): a member month is closed, its course months given their slices, nothing else.
      ...grant("member_months", "update"),
      ...grant("course_months", "update"),
      ...NOTICE_WORK,
      ...grant("outbox", "update"),
      // Whom a person's invoices are made out to, and nothing else of the person.
      ...grant("people", "update"),
      ...pages("purchases", "payments", "withdrawals", "withdrawal-notices", "affiliates", "seats", "people", "outbox", "memberships", "membership-plans"),
    ],
    tables: earningsRead(EARNINGS_TABLES),
    limits: { ...MEMBER_LIMITS, ...NOTICE_LIMITS, ...MAIL_LIMITS, guardian_links: { readable: ["id", "guardian_id", "student_id", "state"] }, people: { writable: [...BILLING_WRITTEN] }, member_months: { writable: ["closed", "rest", "rest_vat"] }, course_months: { writable: ["member_month_id", "slice", "slice_vat"] } },
  },
  {
    key: "head",
    secondFactor: true,
    name: "Head of school",
    permissions: [
      "app:@:staff",
      ...EVERY_TABLE.map(read),
      ...writes(EVERY_TABLE.filter((t) => t !== "settings" && t !== "staff" && !MEMBER_TABLES.includes(t) && !ENGINE_ONLY.includes(t) && t !== NOTICES)),
      HOLDS_ENROL,
      ...MEMBER_WORK,
      ...NOTICE_WORK,
      ...CONTACT_PII.map(pii),
      pii("staff"),
      pii("fee_invoices"),
      "payments:@:refund",
      ...PAGE_REFS.map(view),
      FORMS_PAGE,
    ],
    tables: earningsRead(EARNINGS_TABLES),
    limits: { ...MEMBER_LIMITS, ...NOTICE_LIMITS },
  },
];

/**
 * The columns Adminium works out (a copy, a formula, a rollup, a stamp) are nobody's to write: a copy kept in step is
 * not a lock (`copy.mode: "always"` copies again only when its source moves), so a role that updates a table whole
 * writes everything but those (a copied short name stays the copied name, LA39; a course's state on its lessons stays
 * the course's, T19b A6). A role that names its own `writable` is held to that list.
 */
const WORKED_OUT = new Set(["copy", "formula", "rollup", "stamp"]);
/**
 * On an invoice some of them are only a start, which whoever writes invoices may set otherwise: the name it is made out
 * to, its due day (moved for a family that asks), a line's price and tax rate. A sent invoice is locked but for its due day.
 * And the name on a certificate, which the school may correct.
 */
export const ONLY_A_START: Readonly<Record<string, readonly string[]>> = { fee_invoices: ["billed_to", "due_on"], fee_invoice_lines: ["rate", "tax_rate"], certificates: ["full_name"] };
/**
 * A lesson stays in the course it was made for: what students did in it was counted there, so moved away it would leave
 * them a finished lesson the course no longer has. And a certificate by hand is the head's and a teacher's to give
 * (E14), not of whoever else keeps enrolments.
 */
const STAYS: Readonly<Record<string, readonly string[]>> = { lessons: ["course_id"] };
/** Adminium's own: no role writes them. */
const ADMINIUMS: Readonly<Record<string, readonly string[]>> = { progress: ["earned", "done_before"] };
const GIVES_CERTIFICATES = new Set(["head", "teacher"]);
const WRITABLE = new Map(
  TABLES.map((t) => [
    t.ref,
    t.columns.filter((c) => c.role !== "pk" && c.role !== "created_at" && ADMINIUMS[t.ref]?.includes(c.ref) !== true && (ONLY_A_START[t.ref]?.includes(c.ref) === true || !Object.keys((c.rules ?? {}) as Record<string, unknown>).some((r) => WORKED_OUT.has(r)))).map((c) => c.ref),
  ]),
);
const COPIED = new Set(TABLES.filter((t) => t.columns.some((c) => ((c.rules ?? {}) as Record<string, unknown>)["copy"] !== undefined)).map((t) => t.ref));

export const ROLES = WRITTEN_ROLES.map((role) => {
  const limits: Record<string, Record<string, unknown>> = { ...((role as { limits?: Record<string, Record<string, unknown>> }).limits ?? {}) };
  for (const table of COPIED) {
    if (!role.permissions.includes(`table:@${table}:update`) || limits[table]?.["writable"] !== undefined) continue;
    limits[table] = { ...limits[table], writable: WRITABLE.get(table)!.filter((c) => STAYS[table]?.includes(c) !== true && !(table === "enrolments" && c === "certify_asked" && !GIVES_CERTIFICATES.has(role.key))) };
  }
  // How many checks somebody passed is counted over every go at a quiz, and these roles reach only their own courses':
  // they read whether the lesson is finished, which says the same.
  if ((limits["attempts"]?.["rows"] as { read?: unknown } | undefined)?.read !== undefined) limits["progress"] = { ...limits["progress"], readable: TABLES.find((t) => t.ref === "progress")!.columns.map((c) => c.ref).filter((c) => c !== "checks_passed") };
  // And when somebody of the whole school began a lesson is not theirs to read.
  if ((limits["progress"]?.["rows"] as { read?: unknown } | undefined)?.read !== undefined) limits["lessons"] = { ...limits["lessons"], readable: TABLES.find((t) => t.ref === "lessons")!.columns.map((c) => c.ref).filter((c) => c !== "begun") };
  if (role.permissions.includes("table:@enrolments:create") && !GIVES_CERTIFICATES.has(role.key)) limits["enrolments"] = { ...limits["enrolments"], creatable: WRITABLE.get("enrolments")!.filter((c) => c !== "certify_asked") };
  return { ...role, limits };
});