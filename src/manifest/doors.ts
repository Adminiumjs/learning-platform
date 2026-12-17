/**
 * Every door the comps draw on the customer side (`designs/plan-92/build/
 * entries.mjs`, 85 of them), and how each is served today: by a public entry
 * of `public.ts` (`table` and `method`), by Adminium itself (`engine`: the legal pages, sign-out
 * and, since rc.13, the membership door the public client reads through
 * `memberships.*`), or not
 * yet, waiting on a named change (`waits`). `doors.test.ts` keeps the list
 * honest: a served door has its entry, and the entries stay under the cap.
 *
 * The waits:
 *   LA1   gate conditions: what a learner may read or write because they
 *         hold an enrolment, an unlock or a seat. Adminium 0.4.0-rc.13's
 *         `holds` (a membership, or rows of the app's naming the person) is
 *         its base, but on its own it would open every lesson of a course
 *         at once: no date window, drip, class release or prerequisite, no
 *         files, and no gate on an update or a delete. So these doors stay
 *         shut until LA1, rather than open wider than the comps;
 *   LA3   gated media; LA4 the quiz door; LA6 seats; LA7 the calendar feed;
 *   LA10  guardians; LA13 devices; LA14 the accessibility legal kind;
 *   LA16  sale evidence (checkout);
 *   invoices      the Invoices add-on's `invoice@1` tables;
 *   LA24          a public list's children (a published course's outline):
 *                 `visibleWith` needs a claimed person today (new ask);
 *   LA25          a signed-in person's own data download (new ask);
 *   LA26          the legal kit's "Cancel a contract" beside the app's own
 *                 withdrawals (D55): one table or two, decided at T15;
 *   name-formula  the check's name (D53), a formula column on certificates.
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
  V.waits("Course page (S2)", "LA24"),
  V.entry("Programme page (S3)", "programmes"),
  V.engine("Membership plans (S4)", "memberships.available"),
  V.entry("Compare the ways in (S18)", "offers"),
  V.waits("Open course, no sign-in (S2 open)", "LA24", "LA3"),
  V.entry("Certificate check (S22)", "certificates"),
  V.engine("Legal notice", "legal pages"),
  V.engine("Privacy", "legal pages"),
  V.engine("Terms", "legal pages"),
  V.engine("Withdrawal", "legal pages"),
  V.waits("Accessibility", "LA14"),
  V.waits("Referral consent (S23)", "LA16"),
  V.entry("Apply to a programme (S3)", "applications", "POST"),

  I.entry("Send code (S6)", "people"),
  I.entry("Check code, keep me signed in (S6)", "people"),
  I.entry("Age question (S6)", "people", "PATCH"),
  I.engine("Sign out everywhere (S20)", "account routes"),

  L.entry("Today (S7, one entry, three shapes)", "enrolments"),
  L.waits("Lesson (S8)", "LA1", "LA3"),
  L.waits("Save position", "LA1"),
  L.waits("Mark done", "LA1"),
  L.waits("Notes: add, edit, delete", "LA1"),
  L.waits("Discussion (S9)", "LA1"),
  L.waits("Ask or reply", "LA1"),
  L.waits("Report a post", "LA1"),
  L.waits("Study room (S10)", "LA1"),
  L.waits("Post to a room", "LA1"),
  L.waits("Assignment (S11)", "LA1"),
  L.waits("Save draft", "LA1"),
  L.waits("Hand in, with files", "LA1", "LA14"),
  L.entry("Ask for an extension", "extensions", "POST"),
  L.entry("Peer review (S12)", "peer_assignments"),
  L.waits("Send feedback", "LA1"),
  L.waits("Quiz rules (S13)", "LA4"),
  L.waits("Start attempt", "LA4"),
  L.waits("Fetch a question", "LA4"),
  L.waits("Save an answer", "LA4"),
  L.waits("Hand in attempt", "LA4"),
  L.entry("Quiz result", "attempts"),
  L.entry("Grades and certificates (S14)", "grades"),
  L.entry("Report card (print)", "report_cards"),
  L.waits("Schedule (S15)", "LA1"),
  L.waits("Calendar feed (ICS)", "LA7"),
  L.waits("Reset the feed link", "LA7"),
  L.waits("Live class panel (S16)", "LA1", "LA3"),
  L.waits("Session code", "LA1"),
  L.waits("Ask the teacher, live", "LA1"),
  L.entry("Saved (S17)", "saved_courses"),
  L.entry("Save or unsave", "saved_courses", "PATCH"),
  L.entry("Messages (S19)", "conversations"),
  L.entry("Write or reply", "conversation_messages", "POST"),

  M.waits("Start checkout (S5)", "LA16"),
  M.waits("Enrol free", "LA1"),
  M.waits("Use a credit", "LA1"),
  M.entry("Join the waiting list", "waiting_list", "POST"),
  M.waits("Ask a guardian to approve", "LA10"),
  M.entry("Purchases", "purchases"),
  M.engine("Membership", "memberships.mine and join"),
  M.engine("Cancel, undo", "memberships.cancel and undo"),
  M.engine("Change plan from the next renewal", "memberships.change"),
  M.engine("Change card", "memberships.manage"),
  M.waits("Invoices", "invoices"),
  M.entry("Withdraw (form)", "withdrawals"),
  M.waits("Withdraw (confirm)", "LA26"),

  A.entry("Account (S20)", "people"),
  A.entry("Edit details", "people", "PATCH"),
  A.waits("Accept, decline or end a guardian link", "LA10"),
  A.entry("My applications", "applications"),
  A.waits("Devices", "LA13"),
  A.waits("Download my data", "LA25"),
  A.engine("Ask to erase", "forget on the sign-in entry"),

  T.waits("Team seats (S21)", "LA6"),
  T.waits("Invite to a seat", "LA6"),
  T.waits("Remove or cancel an invite", "LA6"),

  G.waits("Invitation", "LA10"),
  G.waits("Prove e-mail (send code)", "LA10"),
  G.waits("Prove e-mail (check code)", "LA10"),
  G.waits("My students (G1)", "LA10"),
  G.waits("Student, read-only tabs (G2)", "LA10"),
  G.waits("Approve and pay, or decline", "LA10"),
  G.waits("Absence note", "LA10"),
  G.waits("Weekly summary", "LA10"),

  F.entry("Referrals (S23)", "referrals"),
  F.waits("Tax details", "LA16"),
];

export const WAIT_REASONS = ["LA1", "LA3", "LA4", "LA6", "LA7", "LA10", "LA13", "LA14", "LA16", "invoices", "LA24", "LA25", "LA26", "name-formula"];

// ── The staff side: the office, finance, the head, memberships and set-up (O1–O11, plan 92 T16) ──────────────────────

/** Who reads a staff screen. `owner` is the install's admin: no role, every grant. */
export type StaffRole = "office" | "finance" | "head" | "instructor" | "owner";
export type StaffScreen = "O1" | "O2" | "O3" | "O4" | "O5" | "O6" | "O7" | "O8" | "O9" | "O10" | "O11";

/**
 * The eleven screens and who has each in their menu: the comps' `ROLE_NAV` (`designs/plan-92/build/lib.mjs:224`). The
 * office has Office and Reports; finance Money and Reports; the head everything but Settings; an open-teaching
 * instructor only their own earnings (O6); the owner everything, and alone the school's settings and set-up.
 */
export const STAFF_SCREENS: Record<StaffScreen, { title: string; roles: StaffRole[] }> = {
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
const O9 = s("O9", ["owner"]), O10 = s("O10", ["finance", "head"]), O11 = s("O11", ["owner"]);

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
  O2.waits("Students and guardians get an e-mail", "LA19"),

  O3.t("Applications", "applications"),
  O3.t("Accept, decline or ask for more", "applications", "update"),
  O3.engine("An application's answers", "Forms add-on"),
  O3.t("Pick a person", "people"),
  O3.t("Invite a person", "people", "create"),
  O3.t("Offline enrolment", "enrolments", "create"),
  O3.t("Paid outside Adminium (D4)", "payments", "create"),
  O3.t("Guardian links by state", "guardian_links"),
  O3.t("Confirm a link with the outside check (D45)", "guardian_links", "update"),
  O3.waits("Import students and what each owns", "LA11"),
  O3.waits("Invitations: expiry and bounces", "LA11"),

  O4.t("Staff and their roles", "staff"),
  O4.owner("Invite staff (DT16-1)", "staff", "create"),
  O4.waits("Second factor per person", "LA23"),
  O4.t("Review queue", "courses", "read"),
  O4.t("Approve or send back", "courses", "update", ["head"]),
  O4.t("Applications to teach (LA12)", "applications"),
  O4.t("Share rules", "share_rules"),
  O4.t("Set a share rule", "share_rules", "update", ["head"]),
  O4.t("Hand over a teacher's courses", "course_staff", "update"),
  O4.t("Hand over a teacher's classes", "class_staff", "update"),

  O5.waits("Invoices per student or class", "invoices"),
  O5.t("Record an outside payment", "payments", "create"),
  O5.waits("Credit note on a refund", "CR-INV-1"),
  O5.waits("B2B: VAT number and reverse charge", "CR-INV-2"),
  O5.waits("Pause access while a fee is overdue (D38)", "invoices", "LA1"),

  O6.waits("Ledger lines, append-only", "Earnings"),
  O6.waits("The membership share per member", "Earnings"),
  O6.waits("Issue statement", "Earnings"),
  O6.waits("Record payout, in two steps", "Earnings"),
  O6.waits("Add a correction", "Earnings"),
  O6.waits("Lines equal payments for the month", "Earnings", "LA21"),
  O6.t("Share rules", "share_rules", "read", ["finance", "head", "instructor"]),
  { screen: "O6", name: "An instructor's own lines and statement", roles: ["instructor"], waits: ["Earnings"] },

  O7.t("Report cards", "report_cards"),
  O7.t("Publish, in two steps", "report_cards", "update"),
  O7.t("Marks and comments", "report_card_lines"),
  O7.t("Edit a comment", "report_card_lines", "update"),
  O7.t("Marks from the gradebook", "grades"),
  O7.t("Attendance", "attendance"),
  O7.waits("Students and guardians get an e-mail", "LA19"),

  O8.engine("Each card, as a widget query", "widget-data"),
  O8.t("Sales and refunds", "payments"),
  O8.t("Enrolments by way in, completion", "enrolments"),
  O8.t("Which courses are recorded", "courses"),
  O8.t("Attendance per session", "attendance"),
  O8.t("Results by class", "grades"),
  O8.waits("Fees outstanding", "invoices"),

  O9.owner("School settings", "settings", "update"),
  O9.engine("Records kept, and why", "the manifest's record classes"),
  O9.waits("Video players the owner switched on", "LA3"),
  O9.waits("Sign-in limits applied", "LA13"),

  O10.t("Plans", "membership_plans"),
  O10.t("New plan", "membership_plans", "create"),
  O10.t("Edit a plan", "membership_plans", "update"),
  O10.t("Collections and their courses", "plan_courses", "create"),
  O10.t("Members by status", "memberships"),
  O10.t("A staff note on a member", "memberships", "update"),
  O10.t("A member's periods", "membership_periods"),
  O10.engine("Failures, pause, cancel, refund a period", "memberships", "memberships:@:manage"),
  O10.engine("Move a price (plan 90 M1 F)", "memberships", "memberships:@:manage"),
  O10.waits("Members in the sample", "LA28"),

  O11.owner("The school", "settings", "update"),
  O11.t("The first course", "courses", "create", ["owner"]),
  O11.t("How students get in", "offers", "create", ["owner"]),
  O11.engine("Which kinds of school (D2)", "modules"),
  O11.engine("A second factor for every role (Q24, until LA23)", "auth.require2fa"),
  O11.engine("Payments: Studio, or none (D4)", "Studio › Payments"),
  O11.engine("Add sample data", "sample data job"),
];

export const STAFF_WAIT_REASONS = ["LA1", "LA3", "LA11", "LA13", "LA19", "LA21", "LA23", "LA28", "invoices", "CR-INV-1", "CR-INV-2", "Earnings"];
