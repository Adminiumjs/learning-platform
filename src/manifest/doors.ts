/**
 * Every door the comps draw on the customer side (`designs/plan-92/build/
 * entries.mjs`, 85 of them, and LA60's membership start), and how each is served today: by a public entry
 * of `public.ts` (`table` and `method`), by Adminium itself (`engine`: the legal pages, sign-out
 * and, since rc.13, the membership door the public client reads through
 * `memberships.*`), or not
 * yet, waiting on a named change (`waits`). `doors.test.ts` keeps the list
 * honest: a served door has its entry, and the entries stay under the cap.
 *
 * No door waits: Adminium 0.4.4 landed the last, LA26 (the buyer's withdraw door on the purchases payable).
 */
export type Door =
  | { group: string; name: string; table: string; method: "GET" | "POST" | "PATCH" }
  | { group: string; name: string; engine: string }
  | { group: string; name: string; waits: string[] };

const g = (group: string) => ({
  entry: (name: string, table: string, method: "GET" | "POST" | "PATCH" = "GET"): Door => ({ group, name, table, method }),
  engine: (name: string, engine: string): Door => ({ group, name, engine }),
  waits: (name: string, ...waits: string[]): Door => ({ group, name, waits }),
});
const V = g("Visitor"), I = g("Sign-in"), L = g("Learning"), M = g("Money"), A = g("Account"), T = g("Team"), G = g("Guardian"), F = g("Affiliate");

export const DOORS: Door[] = [
  V.entry("Courses (S1)", "courses"),
  V.entry("Course page (S2)", "modules"),
  V.entry("Programme page (S3)", "programmes"),
  V.engine("Membership plans (S4)", "memberships.available"),
  V.entry("Compare the ways in (S18)", "offers"),
  V.entry("Open course, no sign-in (S2 open)", "lessons"),
  V.entry("Certificate check (S22)", "certificates"),
  V.engine("Legal notice", "legal pages"),
  V.engine("Privacy", "legal pages"),
  V.engine("Terms", "legal pages"),
  V.engine("Withdrawal", "legal pages"),
  V.engine("Accessibility", "legal pages (LA14)"),
  V.entry("Referral consent (S23)", "referrals", "POST"),
  V.entry("Apply to a programme (S3)", "applications", "POST"),

  I.entry("Send code (S6)", "people"),
  I.entry("Check code, keep me signed in (S6)", "people"),
  I.entry("Age question (S6)", "people", "PATCH"),
  I.entry("Make an account", "sign_ups", "POST"),
  I.entry("First visit", "first_visits", "POST"),
  I.engine("Sign out everywhere (S20)", "account routes"),

  L.entry("Today (S7, one entry, three shapes)", "enrolments"),
  L.entry("Lesson (S8)", "lessons"),
  L.entry("Save position", "progress", "PATCH"),
  L.entry("Mark done", "progress", "PATCH"),
  L.entry("Notes: add, edit, delete", "notes", "POST"),
  L.entry("Discussion (S9)", "posts"),
  L.entry("Ask or reply", "posts", "POST"),
  L.entry("Report a post", "reports", "POST"),
  L.entry("Study room (S10)", "rooms"),
  L.entry("Post to a room", "posts", "POST"),
  L.entry("Assignment (S11)", "assignments"),
  L.entry("Save draft", "submissions", "POST"),
  // The text and its files (LA35, LA50: uploaded, then the list written).
  L.entry("Hand in, with files", "submissions", "PATCH"),
  L.entry("Ask for an extension", "extensions", "POST"),
  L.entry("Peer review (S12)", "peer_assignments"),
  L.entry("Send feedback", "peer_reviews", "POST"),
  L.engine("Quiz rules (S13)", "the quiz door on the assignment (LA4, Forms' quiz forms)"),
  L.engine("Start attempt", "the quiz door (LA4)"),
  L.engine("Fetch a question", "the quiz door (LA4)"),
  L.engine("Save an answer", "the quiz door (LA4)"),
  L.engine("Hand in attempt", "the quiz door (LA4)"),
  L.entry("Quiz result", "attempts"),
  L.entry("Grades and certificates (S14)", "grades"),
  L.entry("Report card (print)", "report_cards"),
  L.entry("Schedule (S15)", "sessions"),
  L.engine("Calendar feed (ICS)", "calendar on the sign-in entry (LA7)"),
  L.engine("Reset the feed link", "calendar-feed renew (LA7)"),
  L.entry("Live class panel (S16)", "sessions"),
  L.entry("Session code", "attendance", "POST"),
  L.entry("Ask the teacher, live", "posts", "POST"),
  L.entry("Saved (S17)", "saved_courses"),
  L.entry("Save or unsave", "saved_courses", "PATCH"),
  L.entry("Messages (S19)", "conversations"),
  L.entry("Write or reply", "conversation_messages", "POST"),

  M.entry("Start checkout (S5)", "purchases", "POST"),
  M.engine("Pay in parts", "memberships.join: a plan of one course in maxPeriods parts (D36)"),
  M.engine("Enrol free", "the enrol door of the enrolments entry (LA36)"),
  M.engine("Use a credit", "the enrol door of the enrolments entry (LA36)"),
  M.engine("Start with a membership", "the enrol door of the enrolments entry (LA60)"),
  M.entry("Join the waiting list", "waiting_list", "POST"),
  M.entry("Ask a guardian to approve", "approvals", "POST"),
  M.entry("Purchases", "purchases"),
  M.engine("Membership", "memberships.mine and join"),
  M.engine("Cancel, undo", "memberships.cancel and undo"),
  M.engine("Change plan from the next renewal", "memberships.change"),
  M.engine("Change card", "memberships.manage"),
  M.entry("Invoices", "fee_invoices"),
  M.entry("Withdraw (form)", "withdrawals"),
  M.engine("Withdraw (confirm)", "payments.withdraw on the buyer's own purchase (LA26)"),
  M.engine("Withdraw from a membership", "memberships.withdraw"),
  // Linked from the foot of every page, for anybody: the same answer to every address (§ 356a and § 312k BGB).
  M.entry("Withdraw, no sign-in", "withdrawal_notices", "POST"),
  M.engine("Cancel a membership, no sign-in", "memberships.cancelForm"),

  A.entry("Account (S20)", "people"),
  A.entry("Edit details", "people", "PATCH"),
  A.engine("Accept, decline or end a guardian link", "guardian doors (LA10)"),
  A.entry("My applications", "applications"),
  A.engine("Devices", "kept devices (LA13)"),
  A.engine("Download my data", "download on the sign-in entry (LA25)"),
  A.engine("Ask to erase", "forget on the sign-in entry"),

  T.entry("Team seats (S21)", "seats"),
  T.entry("Invite to a seat", "seat_holders", "POST"),
  T.engine("Remove or cancel an invite", "seats remove door (LA6)"),
  T.engine("Take a seat", "seats take door (LA6)"),

  G.engine("Invitation", "the guardian_invite mail (K3, LA44) and the guardian doors (LA10)"),
  G.entry("Prove e-mail (send code)", "people"),
  G.entry("Prove e-mail (check code)", "people"),
  G.engine("My students (G1)", "guardian doors (LA10)"),
  G.entry("Student, read-only tabs (G2)", "grades"),
  G.entry("Approve and pay, or decline", "approvals", "PATCH"),
  G.entry("Absence note", "absence_notes", "POST"),
  G.entry("Weekly summary", "attendance"),

  F.entry("Referrals (S23)", "referrals"),
  F.entry("Tax details", "affiliates", "PATCH"),
];

export const WAIT_REASONS: string[] = [];

// ── The staff side: the office, finance, the head, memberships and set-up (O1–O11, plan 92 T16) ──────────────────────

/** Who reads a staff screen. `owner` is the install's admin: no role, every grant. */
export type StaffRole = "office" | "finance" | "head" | "instructor" | "teacher" | "assistant" | "owner";
/** T16's O1–O11, and the teachers' screens as T15 builds them (T15a: E1–E5, E7; T15b: E6, E8–E13, E16). */
export type StaffScreen = "O1" | "O2" | "O3" | "O4" | "O5" | "O6" | "O7" | "O8" | "O9" | "O10" | "O11" | "O12" | "E1" | "E2" | "E3" | "E4" | "E5" | "E6" | "E7" | "E8" | "E9" | "E10" | "E11" | "E12" | "E13" | "E16";

/**
 * The eleven screens and who has each in their menu: the comps' `ROLE_NAV` (`designs/plan-92/build/lib.mjs:224`). The
 * office has Office and Reports; finance Money and Reports; the head everything but Settings; an open-teaching
 * instructor only their own earnings (O6); the owner everything, and alone the school's settings and set-up.
 */
export const STAFF_SCREENS: Partial<Record<StaffScreen, { title: string; roles: StaffRole[] }>> = {
  O1: { title: "Programmes", roles: ["office", "head", "owner"] },
  O2: { title: "Terms and timetable", roles: ["office", "head", "owner"] },
  O3: { title: "Admissions", roles: ["office", "head", "owner"] },
  O4: { title: "Instructors", roles: ["office", "head", "owner"] },
  O5: { title: "Fees", roles: ["finance", "head", "owner"] },
  O6: { title: "Earnings and payouts", roles: ["finance", "head", "instructor", "owner"] },
  O7: { title: "Report cards", roles: ["office", "head", "owner"] },
  O8: { title: "Reports", roles: ["office", "finance", "head", "owner"] },
  O9: { title: "School settings", roles: ["owner"] },
  O10: { title: "Memberships", roles: ["finance", "head", "owner"] },
  O11: { title: "Set up your school", roles: ["owner"] },
  // The withdrawals anybody sends by the form that needs no sign-in.
  O12: { title: "Withdrawals sent by form", roles: ["office", "finance", "head", "owner"] },
  // T15a: the teachers' content screens (the comps' Teach › Today and Content › Courses).
  E1: { title: "Today", roles: ["teacher", "assistant", "instructor", "head", "owner"] },
  E2: { title: "Courses", roles: ["teacher", "instructor", "head", "owner"] },
  E3: { title: "Course outline", roles: ["teacher", "instructor", "head", "owner"] },
  E4: { title: "Lesson editor", roles: ["teacher", "instructor", "head", "owner"] },
  E5: { title: "Quiz", roles: ["teacher", "instructor", "head", "owner"] },
  // E7 opens from Today, so every role with Today reaches it; an instructor reads no sessions (recorded courses, no class).
  E7: { title: "Live class", roles: ["teacher", "assistant", "instructor", "head", "owner"] },
};

export type TableAction = "read" | "create" | "update" | "delete";

/**
 * A staff door: what a screen reads or writes, and who uses it. Served by a table grant (`table` + `action`, held by
 * each role named), by Adminium (`engine`, with the permission it checks when there is one), or not yet (`waits`).
 * `only` marks a write no other role of the screen may hold (the owner's alone).
 */
export type StaffDoor =
  | { screen: StaffScreen; name: string; roles: StaffRole[]; table: string; action: TableAction; only?: true }
  | { screen: StaffScreen; name: string; roles: StaffRole[]; engine: string; permission?: string }
  | { screen: StaffScreen; name: string; roles: StaffRole[]; waits: string[] };

const s = (screen: StaffScreen, roles: StaffRole[]) => ({
  t: (name: string, table: string, action: TableAction = "read", who: StaffRole[] = roles): StaffDoor => ({ screen, name, roles: who, table, action }),
  owner: (name: string, table: string, action: TableAction): StaffDoor => ({ screen, name, roles: ["owner"], table, action, only: true }),
  engine: (name: string, engine: string, permission?: string, who: StaffRole[] = roles): StaffDoor => ({ screen, name, roles: who, engine, ...(permission === undefined ? {} : { permission }) }),
  waits: (name: string, ...waits: string[]): StaffDoor => ({ screen, name, roles, waits }),
});
const O1 = s("O1", ["office", "head"]), O2 = s("O2", ["office", "head"]), O3 = s("O3", ["office", "head"]), O4 = s("O4", ["office", "head"]);
const O5 = s("O5", ["finance", "head"]), O6 = s("O6", ["finance", "head"]), O7 = s("O7", ["office", "head"]), O8 = s("O8", ["office", "finance", "head"]);
const O9 = s("O9", ["owner"]), O10 = s("O10", ["finance", "head"]), O11 = s("O11", ["owner"]), O12 = s("O12", ["office", "finance", "head"]);
const E1 = s("E1", ["teacher", "assistant", "head"]);
const E2 = s("E2", ["teacher", "instructor", "head"]);
const E3 = s("E3", ["teacher", "instructor", "head"]);
const E4 = s("E4", ["teacher", "instructor", "head"]);
const E5 = s("E5", ["teacher", "instructor", "head"]);
const E7 = s("E7", ["teacher", "assistant", "head"]);

export const STAFF_DOORS: StaffDoor[] = [
  O1.t("Programmes", "programmes"),
  O1.t("New programme", "programmes", "create"),
  O1.t("Edit a programme", "programmes", "update"),
  O1.t("A programme's courses", "programme_courses"),
  O1.t("School years and their curriculum", "year_levels"),
  O1.t("Classes per year", "classes"),
  O1.t("Bundles", "offer_courses"),
  O1.t("Close the year: each student's move", "year_moves", "create"),
  O1.t("Close the year: next year's class", "class_members", "create"),
  O1.t("Close the year: this year's class ends", "class_members", "update"),
  O1.t("Close the year: refused while report cards are drafts", "report_cards"),

  O2.t("Terms", "terms"),
  O2.t("Edit a term", "terms", "update"),
  O2.t("Breaks and pasted holidays (dates only, D26)", "term_breaks", "create"),
  O2.t("Weekly slots", "timetable_slots"),
  O2.t("Edit a slot", "timetable_slots", "update"),
  O2.t("A one-off change: cancel, move, substitute", "timetable_changes", "create"),
  O2.t("Meeting links per live class", "classes", "update"),
  O2.engine("Students and guardians get an e-mail", "the outbox's class_changed, to each member and their guardians (LA44)"),

  O3.t("Applications", "applications"),
  O3.t("Accept, decline or ask for more", "applications", "update"),
  O3.engine("An application's answers", "Forms add-on"),
  O3.t("Pick a person", "people"),
  O3.t("Invite a person", "people", "create"),
  O3.t("Offline enrolment", "enrolments", "create"),
  O3.t("Paid outside Adminium (D4)", "payments", "create"),
  O3.t("Guardian links by state", "guardian_links"),
  O3.t("Confirm a link with the outside check (D45)", "guardian_links", "update"),
  O3.t("Import students and what each owns", "enrolments", "create"),
  O3.engine("Invitations: bounces", "the outbox stamps people.bounced_at (recipient.bounced)"),
  O3.t("Invitations: expiry (LA43)", "guardian_links", "update"),

  O4.t("Staff and their roles", "staff"),
  O4.owner("Invite staff (DT16-1)", "staff", "create"),
  O4.engine("Second factor per person", "rules.secondFactor on staff.has_second_factor (LA63)"),
  O4.t("Review queue", "courses", "read"),
  O4.t("Approve or send back", "courses", "update", ["head"]),
  O4.t("Applications to teach (LA12)", "applications"),
  O4.engine("Share rules", "Earnings' rules, read through roles[].tables"),
  O4.engine("Set a share rule", "Earnings' rules, written by its own Earnings · finance role"),
  O4.t("Hand over a teacher's courses", "course_staff", "update"),
  O4.t("Hand over a teacher's classes", "class_staff", "update"),

  O5.t("Invoices per student or class", "fee_invoices"),
  O5.t("Record an outside payment", "fee_invoice_payments", "create"),
  O5.t("Credit note on a refund", "fee_credit_notes", "create"),
  O5.t("B2B: VAT number and reverse charge", "fee_invoices", "update"),
  O5.t("Pause access while a fee is overdue (D38)", "fee_invoices", "update"),
  O5.t("Send an invoice, with whom it is made out to", "fee_invoices", "update"),
  O5.t("Whom a person's invoices are made out to", "people", "update", ["finance", "head"]),
  O5.t("Send an invoice's e-mail again", "outbox", "update", ["finance", "head"]),

  O6.engine("Ledger lines, append-only", "Earnings' lines, posted by payments and money events, read through roles[].tables"),
  O6.t("The membership share per member", "member_months"),
  O6.engine("Issue statement", "Earnings' statements, written by its own Earnings · finance role"),
  O6.engine("Record payout, in two steps", "Earnings' payouts, written by its own Earnings · finance role"),
  O6.engine("Add a correction", "Earnings' corrections, written by its own Earnings · finance role"),
  O6.t("Lines equal payments for the month", "payments"),
  O6.engine("Share rules", "Earnings' rules, read through roles[].tables", undefined, ["finance", "head", "instructor"]),
  { screen: "O6", name: "An instructor's own lines and statement", roles: ["instructor"], engine: "Earnings' tables through staff_payees (roles[].tables, host)" },

  O7.t("Report cards", "report_cards"),
  O7.t("Publish, in two steps", "report_cards", "update"),
  O7.t("Marks and comments", "report_card_lines"),
  O7.t("Edit a comment", "report_card_lines", "update"),
  O7.t("Marks from the gradebook", "grades"),
  O7.t("Attendance", "attendance"),
  O7.engine("Students and guardians get an e-mail", "the outbox's report_card, to the student and their guardians (LA44)"),

  O8.engine("Each card, as a widget query", "widget-data"),
  O8.t("Sales and refunds", "payments"),
  O8.t("Enrolments by way in, completion", "enrolments"),
  O8.t("Which courses are recorded", "courses"),
  // Finance reads no attendance and no grades (T19b A8): its O8 has neither card.
  O8.t("Attendance per session", "attendance", "read", ["office", "head"]),
  O8.t("Results by class", "grades", "read", ["office", "head"]),
  O8.t("Fees outstanding", "fee_invoices"),

  O9.owner("School settings", "settings", "update"),
  O9.engine("Records kept, and why", "the manifest's record classes"),
  O9.engine("Video players the owner switched on", "Studio › Settings › Video players (LA3)"),
  O9.engine("Sign-in limits applied", "claim.remember setting (LA13)"),

  O10.t("Plans", "membership_plans"),
  O10.t("New plan", "membership_plans", "create"),
  O10.t("Edit a plan", "membership_plans", "update"),
  O10.t("Collections and their courses", "plan_courses", "create"),
  O10.t("Members by status", "memberships"),
  O10.t("A staff note on a member", "memberships", "update"),
  O10.t("A member's periods", "membership_periods"),
  O10.engine("Failures, pause, cancel, refund a period", "memberships", "memberships:@:manage"),
  O10.engine("Move a price (plan 90 M1 F)", "memberships", "memberships:@:manage"),
  O10.engine("Members in the sample", "sampleData.memberships (LA28)"),

  O11.owner("The school", "settings", "update"),
  O11.t("The first course", "courses", "create", ["owner"]),
  O11.t("How students get in", "offers", "create", ["owner"]),
  O11.engine("Which kinds of school (D2)", "modules"),
  O11.engine("A second factor for every role (Q24)", "roles.secondFactor (LA23)"),
  O11.engine("Payments: Studio, or none (D4)", "Studio › Payments"),
  O11.engine("Add sample data", "sample data job"),

  O12.t("Withdrawals sent by form", "withdrawal_notices"),
  O12.t("Link the purchase, note what was done, tick it off", "withdrawal_notices", "update"),
  O12.t("The sender's purchases", "purchases"),
  O12.t("The sender's memberships", "memberships"),
  O12.t("Take a purchase back", "purchases", "update", ["finance", "head"]),

  // T15a E1: each part read under the person's own rows; a part a role may not read is left out (the instructor's
  // names, D50; an assistant's reports and extensions, E1r).
  E1.t("Work to grade", "submissions"),
  E1.t("Quiz essays waiting for a mark", "attempts"),
  E1.t("Unanswered questions", "posts", "read", ["teacher", "assistant", "instructor", "head"]),
  E1.t("Reports on posts", "reports", "read", ["teacher", "head"]),
  E1.t("Extension requests", "extensions", "read", ["teacher", "head"]),
  E1.t("Students' names", "people"),
  E1.t("This week's classes", "sessions"),
  E1.t("Students in a class", "class_members"),
  E1.t("When the next lessons open", "class_releases", "read", ["teacher", "head"]),
  E1.t("The term's week", "terms"),

  // T15a E2: a teacher's and an instructor's own courses; publishing, new, copy and the ways in are the head's.
  E2.t("Courses", "courses"),
  E2.t("Details (each role its own columns)", "courses", "update"),
  E2.t("Send a draft for review", "courses", "update", ["teacher", "instructor"]),
  E2.t("Publish", "courses", "update", ["head"]),
  E2.t("New course, a draft", "courses", "create", ["head"]),
  E2.t("Copy a course: its outline and lessons", "lessons", "create", ["head"]),
  E2.t("Prices", "offers", "read", ["teacher", "head"]),
  E2.t("Ways in: price, parts, refund rule", "offers", "update", ["head"]),
  E2.t("Ways in: a course's first offer", "offers", "create", ["head"]),
  E2.t("Membership plans and credits", "membership_plans", "read", ["head"]),
  E2.t("In a collection", "plan_courses", "create", ["head"]),
  E2.t("Out of a collection", "plan_courses", "delete", ["head"]),
  E2.t("Certificates (T18's panel)", "courses", "update", ["teacher", "head"]),
  E2.engine("Export and import (T18's panel; files through LA33)", "files"),
  E2.t("The FernUSG switch (§4.7)", "courses", "update", ["head"]),

  // T15a E3: the outline of a course of one's own; releases per class are the class's teachers' (LA1).
  E3.t("Modules", "modules"),
  E3.t("Add a module", "modules", "create"),
  E3.t("Reorder modules", "modules", "update"),
  E3.t("Lessons", "lessons"),
  E3.t("Add a lesson", "lessons", "create"),
  E3.t("Reorder lessons; a course's own lesson dates", "lessons", "update"),
  E3.t("Delete a lesson", "lessons", "delete"),
  E3.t("Prerequisites", "lesson_prerequisites"),
  E3.t("Add a prerequisite", "lesson_prerequisites", "create"),
  E3.t("Remove a prerequisite", "lesson_prerequisites", "delete"),
  E3.t("The course's classes", "classes", "read", ["teacher", "head"]),
  E3.t("Releases per class", "class_releases", "read", ["teacher", "head"]),
  E3.t("Release a module to a class", "class_releases", "create", ["teacher", "head"]),
  E3.t("Move a release", "class_releases", "update", ["teacher", "head"]),
  E3.t("Live parts", "sessions", "read", ["teacher", "head"]),
  E3.t("Drip from enrolment (LA1)", "courses", "update", ["teacher", "head"]),

  // T15a E4: a lesson of one's own course; media through the staff session (LA33), links to the engine's players (LA3).
  E4.t("The lesson", "lessons"),
  E4.t("Title and text (Markdown, sanitised, D47)", "lessons", "update"),
  E4.t("Its media", "lesson_media"),
  E4.t("A film, a file, captions (LA33 upload, LA14 types)", "lesson_media", "create"),
  E4.t("Remove a film or a file", "lesson_media", "delete"),
  E4.engine("Upload through the staff session (LA33)", "POST /api/v1/files"),
  E4.engine("Which players the owner switched on (LA3)", "Studio › Settings › Video players"),
  E4.t("What it is: an assignment, a peer review, a quiz", "assignments", "create"),
  E4.t("The assignment's brief, due, points", "assignments", "update"),
  E4.t("Plain again", "assignments", "delete"),
  E4.t("Locked once work is in", "submissions", "read", ["teacher", "head"]),
  E4.t("Peer review (T18's panel)", "rubrics", "read"),

  // T15a E5: the quiz's rules on its host row; questions and key in Forms (CR-FORMS-3); extra time on the class place.
  E5.t("The quiz's settings", "assignments"),
  E5.t("Attempts, time limit, window, reveal", "assignments", "update"),
  E5.t("Open now, for the live class (LA2)", "assignments", "update", ["teacher", "head"]),
  E5.t("Locked once students start (LA4)", "attempts", "read", ["teacher", "head"]),
  E5.t("Students in its classes", "class_members", "read", ["teacher", "head"]),
  E5.t("Extra time", "class_members", "update", ["teacher", "head"]),
  E5.engine("The questions and key in Forms (CR-FORMS-3)", "Forms add-on page", "page:@forms:view"),
  E5.t("Link a teacher's new quiz (form=)", "assignments", "update", ["teacher", "head"]),

  // T15a E7: the live panel beside the call; marks by the class's staff, the code and what opens now by its teachers.
  E7.t("The session", "sessions"),
  E7.t("Show a new code (LA20, `rules.code` renews it)", "sessions", "update", ["teacher", "head"]),
  E7.t("Who is here", "attendance"),
  E7.t("Mark a student (staff)", "attendance", "create"),
  E7.t("Move a mark", "attendance", "update"),
  E7.t("Absence notes for the day (D21)", "absence_notes", "read", ["teacher", "head"]),
  E7.t("Questions waiting", "posts"),
  E7.t("Open a quiz now (LA2)", "assignments", "update", ["teacher", "head"]),
  E7.t("Share a file now (LA2, a release for the class)", "class_releases", "create", ["teacher", "head"]),
  E7.t("After: add the recording (T18's panel)", "recordings", "create", ["teacher", "head"]),
];

/**
 * Why a staff door waits: none now. LA34 is Forms 1.0.52's (a teacher who holds Forms' own manager role makes the quiz
 * and the app's role reads its questions), LA37 Adminium 0.4.2's (E5 reads Forms' `form=<key>`).
 */
export const STAFF_WAIT_REASONS: string[] = [];
