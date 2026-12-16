/**
 * Every door the comps draw on the customer side (`designs/plan-92/build/
 * entries.mjs`, 85 of them), and how each is served today: by a public entry
 * of `public.ts` (`table` and `method`), by Adminium itself (`engine`), or not
 * yet, waiting on a named change (`waits`). `doors.test.ts` keeps the list
 * honest: a served door has its entry, and the entries stay under the cap.
 *
 * The waits:
 *   LA1   gate conditions (plan 90's S7 holds as a list): what a learner may
 *         read or write because they hold an enrolment, a unlock or a seat;
 *   LA3   gated media; LA4 the quiz door; LA6 seats; LA7 the calendar feed;
 *   LA10  guardians; LA13 devices; LA14 the accessibility legal kind;
 *   LA16  sale evidence (checkout);
 *   plan-90       membership plans and their changes;
 *   invoices      the Invoices add-on's `invoice@1` tables;
 *   catalogue     a public list's children (a published course's outline):
 *                 `visibleWith` needs a claimed person today (new ask);
 *   my-data       a signed-in person's own data download (new ask);
 *   withdraw-kit  the legal kit's "Cancel a contract" beside the app's own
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
  V.waits("Course page (S2)", "catalogue"),
  V.entry("Programme page (S3)", "programmes"),
  V.waits("Membership plans (S4)", "plan-90"),
  V.entry("Compare the ways in (S18)", "offers"),
  V.waits("Open course, no sign-in (S2 open)", "catalogue", "LA3"),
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
  M.waits("Use a credit", "LA1", "plan-90"),
  M.entry("Join the waiting list", "waiting_list", "POST"),
  M.waits("Ask a guardian to approve", "LA10"),
  M.entry("Purchases", "purchases"),
  M.waits("Membership", "plan-90"),
  M.waits("Cancel, undo", "plan-90"),
  M.waits("Change plan from the next renewal", "plan-90"),
  M.waits("Change card", "plan-90"),
  M.waits("Invoices", "invoices"),
  M.entry("Withdraw (form)", "withdrawals"),
  M.waits("Withdraw (confirm)", "withdraw-kit"),

  A.entry("Account (S20)", "people"),
  A.entry("Edit details", "people", "PATCH"),
  A.waits("Accept, decline or end a guardian link", "LA10"),
  A.entry("My applications", "applications"),
  A.waits("Devices", "LA13"),
  A.waits("Download my data", "my-data"),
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

export const WAIT_REASONS = ["LA1", "LA3", "LA4", "LA6", "LA7", "LA10", "LA13", "LA14", "LA16", "plan-90", "invoices", "catalogue", "my-data", "withdraw-kit", "name-formula"];
