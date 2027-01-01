/**
 * The school's e-mails (P6): the `outbox` table is the outbox, one row per mail, and Adminium sends each row.
 *
 * A kind is queued by a producer that hears a row being written (`outbox.producers`, up to 64 from Adminium 0.4.0-rc.19,
 * LA40), or by the clock (`every`, `before`: LA41), and goes to one person: the row's own person, through `each` (LA19)
 * every person a class, a course or a link reaches, or through `staff` (LA42) the members of staff a course lists. The
 * kinds and who hears what:
 *
 *   enrolled              a place in a course begins (any way in); a bought one carries its start-now record (B1)
 *   withdrawal_received   a withdrawal is written: what, when, and the refund deadline (B3)
 *   withdrawal_outcome    a withdrawal is refunded or refused (B4)
 *   withdrawal_notice     a withdrawal is sent by the form that needs no sign-in: the receipt, to the address typed
 *   course_changes        the school gives notice that a sold course changes: each active learner, the 30 days (B5)
 *   member_*              plan 90's seven, on the member row Adminium writes (M1–M7)
 *   lessons_opened        a class's release: each member, on the morning of the day it opens (L1)
 *   class_tomorrow        a session the day before, at 17:00: each member of its class, with the recording notice (L2)
 *   saved_class_opens     a new class of a course someone saved: each person who saved it (L5)
 *   work_due              an assignment the day before it is due: each learner of its course (L6)
 *   peer_feedback         a classmate's feedback is sent: the author of the work (L8)
 *   class_changed         a timetable change: each member, and each member's guardians (L3)
 *   recording_up          a session's recording: each member of the class (L4)
 *   graded                a grade is released to the student (L7)
 *   answered              a question is marked answered: its asker (L9)
 *   announcement          an announcement: each member of its class, course or year (L10)
 *   certificate           a certificate is issued (L11), and `certificate_revoked` when it is revoked (T18)
 *   report_card           a report card is published: the student and their guardians (K1)
 *   absence               a student is marked absent: their guardians (K2)
 *   guardian_invite       a guardian link the office or the student starts: the guardian, with a sign-in link (K3)
 *   student_invite        a student the office brings in from a file (O3, LA11): their sign-in link, seven days
 *   guardian_week         Monday at 07:00: each guardian of an active link, about their student's week (K4)
 *   approval_asked        a minor asks to buy: their guardians (K5)
 *   seat_invite           a seat is given: the address the buyer typed (K6)
 *   waiting_place         a waiting-list place is offered (K8)
 *   application_received  an application arrives, and `application_decided` when it is decided (K9, K10)
 *   post_hidden           the class's teachers hide a post: its author, with the reason (T5)
 *   questions_waiting     each morning, a course with questions waiting: its teachers and its instructor (T1)
 *   to_grade              each morning, a course with work handed in and not marked: its teachers and instructor (T2)
 *   post_reported         a post is reported: the course's teachers (T3)
 *   course_reviewed       an instructor's course is approved or sent back: the instructor (T4)
 *
 * Not this app's to send: the sign-in code (Adminium's, A1), a payment's receipt (Adminium's payable receipt, B2),
 * invoices and credit notes (the Invoices add-on's, B6, K7), a payout (the Earnings add-on's, T6). The office's daily
 * summary (T7) is not the outbox's: it is a digest rule by the clock (`digest.ts`, LA51).
 */
import { setting } from "./columns.ts";

/** Each kind and how the office's list names it (the outbox's `kind` column). */
export const MAIL_KINDS = {
  enrolled: "Enrolled",
  withdrawal_received: "Withdrawal received",
  withdrawal_outcome: "Withdrawal outcome",
  withdrawal_notice: "Withdrawal sent by form",
  course_changes: "A course changes",
  member_welcome: "Membership welcome",
  member_failed: "Membership payment failed",
  member_ending: "Membership ending",
  member_ended: "Membership ended",
  member_lapsed: "Membership lapsed",
  member_trial_soon: "Trial ending",
  member_price: "Membership price move",
  lessons_opened: "Lessons opened",
  class_changed: "Class changed",
  recording_up: "Recording is up",
  graded: "Graded",
  answered: "Question answered",
  announcement: "Announcement",
  certificate: "Certificate earned",
  certificate_revoked: "Certificate revoked",
  report_card: "Report card published",
  absence: "Absence recorded",
  guardian_invite: "Guardian invitation",
  student_invite: "Student invitation",
  approval_asked: "Approval asked",
  seat_invite: "Seat invitation",
  waiting_place: "Waiting-list place",
  application_received: "Application received",
  application_decided: "Application decided",
  post_hidden: "Post hidden",
  class_tomorrow: "Class tomorrow",
  saved_class_opens: "A saved course's class opens",
  work_due: "Work due",
  peer_feedback: "Peer feedback",
  guardian_week: "Guardian's week",
  questions_waiting: "Questions waiting",
  to_grade: "Work to mark",
  post_reported: "Post reported",
  course_reviewed: "Course reviewed",
  // The Invoices shape's own (`invoices/invoice@4`): an app built on it sends each of them (O5, the Fees part).
  "invoice-sent": "Invoice sent",
  "invoice-rung-1": "Invoice reminder",
  "invoice-rung-2": "Invoice overdue",
  "invoice-rung-3": "Invoice last reminder",
  "payment-receipt": "Payment receipt",
} as const;
export type MailKind = keyof typeof MAIL_KINDS;
export const KINDS = Object.keys(MAIL_KINDS) as MailKind[];

/** A template's key: the app's own, in the one spelling keys take. */
export const templateKey = (kind: MailKind) => `learning-platform-${kind.replace(/_/g, "-")}`;

/**
 * The outbox's links, by the name a template reads them under (`{{course.title}}`), and each column's table. Every
 * row a producer hears is linked, so its template reads it.
 */
export const MAIL_LINKS = {
  course: ["course_id", "courses", "Course"],
  purchase: ["purchase_id", "purchases", "Purchase"],
  enrolment: ["enrolment_id", "enrolments", "Enrolment"],
  withdrawal: ["withdrawal_id", "withdrawals", "Withdrawal"],
  notice: ["notice_id", "withdrawal_notices", "Withdrawal sent by form"],
  membership: ["membership_id", "memberships", "Membership"],
  release: ["release_id", "class_releases", "Lesson release"],
  change: ["change_id", "timetable_changes", "Timetable change"],
  recording: ["recording_id", "recordings", "Recording"],
  grade: ["grade_id", "grades", "Grade"],
  post: ["post_id", "posts", "Post"],
  announcement: ["announcement_id", "announcements", "Announcement"],
  certificate: ["certificate_id", "certificates", "Certificate"],
  report_card: ["report_card_id", "report_cards", "Report card"],
  attendance: ["attendance_id", "attendance", "Attendance"],
  guardian_link: ["guardian_link_id", "guardian_links", "Guardian link"],
  approval: ["approval_id", "approvals", "Approval"],
  seat_holder: ["seat_holder_id", "seat_holders", "Seat"],
  waiting: ["waiting_id", "waiting_list", "Waiting-list place"],
  application: ["application_id", "applications", "Application"],
  session: ["session_id", "sessions", "Session"],
  class: ["class_id", "classes", "Class"],
  assignment: ["assignment_id", "assignments", "Assignment"],
  peer_review: ["peer_review_id", "peer_reviews", "Peer feedback"],
  report: ["report_id", "reports", "Report"],
  invited: ["invited_id", "people", "Invited student"],
  invitation: ["invitation_id", "invitations", "Invitation"],
  invoice: ["invoice_id", "fee_invoices", "Invoice"],
  payment: ["payment_id", "fee_invoice_payments", "Invoice payment"],
} as const;
type LinkName = keyof typeof MAIL_LINKS;
const col = (link: LinkName) => MAIL_LINKS[link][0];

type Hop = { table: string; from: string; to: string; where?: unknown[] };
const each = (from: string, ...through: Hop[]) => ({ each: { from, through } });
/** A class's members today: joined, not left. */
const MEMBERS: Hop = { table: "class_members", from: "class_id", to: "person_id", where: [{ column: "left_on", notBefore: "today", orEmpty: true }] };
/** A course's learners with a place running. */
const LEARNERS: Hop = { table: "enrolments", from: "course_id", to: "person_id", where: [{ column: "state", in: ["active"] }] };
/** A student's guardians whose link reaches them (active). */
const GUARDIANS: Hop = { table: "guardian_links", from: "student_id", to: "guardian_id", where: [{ column: "state", in: ["active"] }] };

/** A course's teachers, as staff: the course's staff rows that teach it (LA42). */
const TEACHERS = { through: [{ table: "course_staff", from: "course_id", to: "staff_id", where: [{ column: "role", in: ["teacher"] }] }], user: { table: "staff", column: "user_id" } };
/** An open-teaching course's instructor, as staff (LA42). */
const INSTRUCTOR = { from: "instructor_id", user: { table: "staff", column: "user_id" } };
/** How long before a class or a due date its reminder goes: the course's own hours, or the school's (LA41). */
const REMINDER = { via: "course_id", table: "courses", column: "reminder_hours", fallback: setting("reminder_hours"), max: 72 };

const onCreate = (table: string, where?: unknown) => ({ onCreate: { table, ...(where === undefined ? {} : { where }) } });
const onMove = (table: string, column: string, to: unknown, where?: unknown) => ({ onChange: { table, column, to, ...(where === undefined ? {} : { where }) } });
const onMember = (to: string | string[], where?: unknown) => onMove("memberships", "status", to, where);

/** A member's mails (plan 90's seven): each on what Adminium writes on the member row, as Bookings words them. */
const MEMBER_PRODUCERS = [
  // Once, when the contract starts (a trial with a card is one from its first day).
  { kind: "member_welcome", link: col("membership"), ...onMember(["trial", "active"], { column: "way", in: ["provider", "link"] }) },
  { kind: "member_failed", link: col("membership"), ...onMember("past_due", { column: "way", eq: "provider" }), repeat: true },
  { kind: "member_ending", link: col("membership"), ...onMember("ending"), repeat: true },
  { kind: "member_ended", link: col("membership"), ...onMember("ended") },
  { kind: "member_lapsed", link: col("membership"), ...onMember("lapsed"), repeat: true },
  // Three days before a trial without a card ends: the member page, never a link that joins by itself.
  {
    kind: "member_trial_soon",
    link: col("membership"),
    before: { table: "memberships", at: "trial_ends_at", lead: { via: "plan_id", table: "membership_plans", column: "trial_notice_hours", max: 72, at: "09:00" }, where: { column: "status", eq: "trial" } },
  },
  // A price moves at the member's first renewal 30 days or more ahead: told once per move.
  { kind: "member_price", link: col("membership"), onChange: { table: "memberships", columns: ["price_moves_at"], changed: true, where: { column: "price_moves_at", isNull: false } }, repeat: true },
] as const;

/**
 * The Invoices shape's mails, as the shape's outbox writes them (`invoices/invoice@4`), each to whom the invoice bills:
 * the invoice when it is sent, three reminders held for finance to approve or skip (a later one overtakes an earlier,
 * paying or voiding drops them), and a receipt for each payment. In the Fees part, as the tables are. The invoice-sent
 * mail carries the printed invoice through the outbox's link to it, a link of the part (Adminium 0.4.3,
 * `emailTemplates.attachInPart`, LA62). None goes to a minor: the school bills a parent, or hands the invoice over.
 */
const BILLED: Hop[] = [{ table: "fee_invoices", from: "id", to: "buyer_id" }, { table: "people", from: "id", to: "id", where: [{ column: "minor", in: [false] }] }];
const SENT = onMove("fee_invoices", "status", "sent");
/** A reminder waits for a person, and Adminium makes one that is missing again: the invoice itself says it is no minor's. */
const SENT_TO_GROWN = onMove("fee_invoices", "status", "sent", { column: "buyer_minor", eq: false });
const rung = (index: number) => ({
  module: "fees",
  kind: `invoice-rung-${String(index + 1)}` as const,
  link: col("invoice"),
  ...SENT_TO_GROWN,
  hold: true,
  // The days after the due day by the invoice's own ladder (gentle, standard, firm), Invoices' setting: read by a
  // producer of the Fees part, whose feature needs Invoices (Adminium 0.4.3, `outbox.settingInPart`, LA61).
  due: { date: "due_on", days: { setting: { addOn: "invoices", setting: "ladders" }, byColumn: "ladder", index }, at: "09:00" },
  supersede: "rungs",
  dropWhen: [
    { column: "balance", lte: 0, reason: "paid" },
    { column: "status", eq: "void", reason: "void" },
  ],
  ...each("id", ...BILLED),
});
const FEE_PRODUCERS = [
  { module: "fees", kind: "invoice-sent", link: col("invoice"), ...SENT, ...each("id", ...BILLED) },
  // Once more, to the address the buyer has now: finance asks for it on Fees when the first one failed.
  {
    module: "fees",
    kind: "invoice-sent",
    link: col("invoice"),
    onChange: { table: "fee_invoices", columns: ["mail_again_at"], changed: true, where: { column: "status", eq: "sent" } },
    repeat: true,
    ...each("id", ...BILLED),
  },
  rung(0),
  rung(1),
  rung(2),
  { module: "fees", kind: "payment-receipt", link: col("payment"), ...onCreate("fee_invoice_payments"), ...each("document_id", ...BILLED) },
] as const;

/** Every producer the school's mails need (LA44 switches the ones on deletable tables on; `PRODUCERS` is what ships). */
export const ALL_PRODUCERS = [
  ...FEE_PRODUCERS,
  // Buying.
  { kind: "enrolled", link: col("enrolment"), ...onCreate("enrolments", { column: "way", in: ["free", "paid", "parts", "bundle", "membership", "credit", "seat"] }) },
  { kind: "withdrawal_received", link: col("withdrawal"), ...onCreate("withdrawals") },
  { kind: "withdrawal_outcome", link: col("withdrawal"), ...onMove("withdrawals", "state", ["refunded", "refused"]) },
  // The receipt for a withdrawal sent without signing in: to the address typed, whoever it is, capped by the day.
  { kind: "withdrawal_notice", link: col("notice"), ...onCreate("withdrawal_notices"), recipient: { column: "email", name: "name", language: "language" }, dailyCap: 50 },
  // §327r: the notice, to each learner whose place is running, once per notice.
  { kind: "course_changes", link: col("course"), onChange: { table: "courses", columns: ["change_notice_at"], changed: true, where: { column: "change_notice_at", isNull: false } }, repeat: true, ...each("id", LEARNERS) },
  ...MEMBER_PRODUCERS,
  // Learning.
  { kind: "lessons_opened", link: col("release"), ...onCreate("class_releases"), due: { date: "opens_at", days: 0, at: "08:00" }, ...each("class_id", MEMBERS) },
  // L2: the day before a class meets, at 17:00, each member (LA41: `each` on a producer by the clock).
  { kind: "class_tomorrow", link: col("session"), before: { table: "sessions", at: "starts_at", lead: { ...REMINDER, at: "17:00" }, where: { column: "state", in: ["planned"] } }, ...each("class_id", MEMBERS) },
  // L5: a new class of a course someone saved (LA40).
  { kind: "saved_class_opens", link: col("class"), ...onCreate("classes", { column: "state", in: ["planned", "running"] }), ...each("course_id", { table: "saved_courses", from: "course_id", to: "person_id", where: [{ column: "saved", in: [true] }] }) },
  // L6: the day before work is due, each learner of the course (LA41).
  { kind: "work_due", link: col("assignment"), before: { table: "assignments", at: "due_at", lead: { ...REMINDER, at: "09:00" }, where: { column: "kind", in: ["work", "peer"] } }, ...each("course_id", LEARNERS) },
  // L8: a classmate's feedback, once sent and not hidden, to the work's author (LA40).
  {
    kind: "peer_feedback",
    link: col("peer_review"),
    ...onCreate("peer_reviews", { column: "hidden", eq: false }),
    ...each("peer_assignment_id", { table: "peer_assignments", from: "id", to: "submission_id" }, { table: "submissions", from: "id", to: "person_id" }),
  },
  { kind: "class_changed", link: col("change"), ...onCreate("timetable_changes"), ...each("class_id", MEMBERS) },
  { kind: "class_changed", link: col("change"), ...onCreate("timetable_changes"), ...each("class_id", MEMBERS, GUARDIANS) },
  { kind: "recording_up", link: col("recording"), ...onCreate("recordings"), ...each("class_id", MEMBERS) },
  { kind: "graded", link: col("grade"), ...onMove("grades", "released", true) },
  { kind: "answered", link: col("post"), onChange: { table: "posts", columns: ["answered_at"], changed: true, where: { column: "answered_at", isNull: false } } },
  { kind: "announcement", link: col("announcement"), ...onCreate("announcements", { column: "audience", eq: "class" }), ...each("class_id", MEMBERS) },
  { kind: "announcement", link: col("announcement"), ...onCreate("announcements", { column: "audience", eq: "course" }), ...each("course_id", LEARNERS) },
  // L10: the guardians of the students it reaches get a copy (LA40).
  { kind: "announcement", link: col("announcement"), ...onCreate("announcements", { column: "audience", eq: "class" }), ...each("class_id", MEMBERS, GUARDIANS) },
  { kind: "announcement", link: col("announcement"), ...onCreate("announcements", { column: "audience", eq: "course" }), ...each("course_id", LEARNERS, GUARDIANS) },
  {
    kind: "announcement",
    link: col("announcement"),
    ...onCreate("announcements", { column: "audience", eq: "year" }),
    ...each("year_level_id", { table: "classes", from: "year_level_id", to: "id", where: [{ column: "state", in: ["planned", "running"] }] }, MEMBERS),
  },
  { kind: "certificate", link: col("certificate"), ...onCreate("certificates", { column: "revoked_at", isNull: true }) },
  { kind: "certificate_revoked", link: col("certificate"), onChange: { table: "certificates", columns: ["revoked_at"], changed: true, where: { column: "revoked_at", isNull: false } } },
  // School.
  { kind: "report_card", link: col("report_card"), ...onMove("report_cards", "state", "published") },
  { kind: "report_card", link: col("report_card"), ...onMove("report_cards", "state", "published"), ...each("person_id", GUARDIANS) },
  { kind: "absence", link: col("attendance"), ...onCreate("attendance", { column: "mark", eq: "absent" }), ...each("person_id", GUARDIANS) },
  // The guardian proves the mailbox by the sign-in link the mail carries; the school then checks with them (SP3).
  // O3's import (LA11): each student brought in as invited gets their seven-day sign-in link.
  { kind: "student_invite", link: col("invitation"), ...onCreate("invitations"), ...each("id", { table: "invitations", from: "id", to: "person_id" }) },
  // And each time the office sends it again: its moment stamped on a student still invited.
  {
    kind: "student_invite",
    link: col("invited"),
    onChange: { table: "people", columns: ["invited_at"], changed: true, where: [{ column: "state", eq: "invited" }, { column: "waiting_since", isNull: true }] },
    repeat: true,
    ...each("id", { table: "people", from: "id", to: "id" }),
  },
  {
    kind: "guardian_invite",
    link: col("guardian_link"),
    ...onCreate("guardian_links", [{ column: "state", eq: "invited" }, { column: "started_by", in: ["office", "student"] }]),
    ...each("id", { table: "guardian_links", from: "id", to: "guardian_id" }),
  },
  // K4: the guardian's Monday mail, for each active link (LA41: a producer by the week).
  { kind: "guardian_week", link: col("guardian_link"), every: { table: "guardian_links", day: "monday", at: "07:00", where: { column: "state", eq: "active" } }, ...each("id", { table: "guardian_links", from: "id", to: "guardian_id" }) },
  { kind: "approval_asked", link: col("approval"), ...onCreate("approvals", { column: "state", eq: "waiting" }), ...each("student_id", GUARDIANS) },
  // The buyer types the holder's address: the mail goes there, capped (anyone may type an address).
  { kind: "seat_invite", link: col("seat_holder"), ...onCreate("seat_holders"), recipient: { column: "email" }, dailyCap: 200 },
  { kind: "waiting_place", link: col("waiting"), ...onMove("waiting_list", "state", "offered"), repeat: true },
  { kind: "application_received", link: col("application"), ...onCreate("applications", { column: "state", eq: "sent" }) },
  { kind: "application_decided", link: col("application"), ...onMove("applications", "state", ["accepted", "refused"]) },
  { kind: "post_hidden", link: col("post"), ...onMove("posts", "hidden", true, { column: "person_id", isNull: false }) },
  // Staff (LA42). T1, T2: each morning, a course with something waiting tells its teachers, and its instructor.
  { kind: "questions_waiting", link: col("course"), every: { table: "courses", at: "08:00", where: { column: "has_questions", eq: 1 } }, staff: { from: "id", ...TEACHERS } },
  { kind: "questions_waiting", link: col("course"), every: { table: "courses", at: "08:00", where: [{ column: "has_questions", eq: 1 }, { column: "owner", eq: "instructor" }] }, staff: INSTRUCTOR },
  { kind: "to_grade", link: col("course"), every: { table: "courses", at: "08:00", where: { column: "has_to_grade", eq: 1 } }, staff: { from: "id", ...TEACHERS } },
  { kind: "to_grade", link: col("course"), every: { table: "courses", at: "08:00", where: [{ column: "has_to_grade", eq: 1 }, { column: "owner", eq: "instructor" }] }, staff: INSTRUCTOR },
  // T3: a post reported, to the teachers of its course (through the post).
  {
    kind: "post_reported",
    link: col("report"),
    ...onCreate("reports"),
    staff: { from: "post_id", through: [{ table: "posts", from: "id", to: "course_id" }, ...TEACHERS.through], user: TEACHERS.user },
  },
  // T4: an instructor's course approved (published) or sent back (draft), to the instructor.
  { kind: "course_reviewed", link: col("course"), ...onMove("courses", "state", ["published", "draft"], { column: "owner", eq: "instructor" }), repeat: true, staff: INSTRUCTOR },
] as const;

type Producer = (typeof ALL_PRODUCERS)[number];
/** The table a producer hears. */
export const sourceOf = (p: Producer): string => ("onCreate" in p ? p.onCreate.table : "onChange" in p ? p.onChange.table : "every" in p ? p.every.table : p.before.table);

/**
 * The tables some role of this app deletes rows of (`roles.ts`: a teacher's undo, the office removing a change). A mail
 * about such a row lets go of it when it is removed (LA44, Adminium 0.4.0-rc.19), so every producer ships;
 * `mail.test.ts` holds this list to the roles.
 */
export const DELETABLE = new Set([
  "assignments",
  "people",
  "classes",
  "sessions",
  "peer_reviews",
  "reports",
  "enrolments",
  "class_releases",
  "timetable_changes",
  "recordings",
  "grades",
  "posts",
  "announcements",
  "report_cards",
  "attendance",
  "guardian_links",
  "approvals",
  "seat_holders",
  "waiting_list",
  "applications",
]);

/** The producers this release ships: every one (LA40: past 32; LA44: a mail lets go of a removed row). */
export const PRODUCERS = ALL_PRODUCERS;

/** Mails that wait, by what they wait on: none. The office's daily summary (T7) is a digest rule (`digest.ts`, LA51). */
export const MAIL_WAITS = {} as const;

/** The outbox section of the manifest. */
export function outbox() {
  return {
    table: "outbox",
    columns: {
      kind: "kind",
      status: "status",
      to: "to_address",
      language: "language",
      due: "due_at",
      sentAt: "sent_at",
      error: "error",
      repeatKey: "repeat_key",
      skipReason: "skip_reason",
      subjectOverride: "subject_override",
      bodyOverride: "body_override",
      approvedBy: "approved_by",
    },
    links: Object.fromEntries(Object.entries(MAIL_LINKS).map(([name, [column]]) => [name, column])),
    recipient: { via: "person_id", table: "people", email: "email", name: "name", language: "language", bounced: "bounced_at" },
    settings: { table: "settings", name: "school_name", phone: "phone", replyTo: "email" },
    pages: { booking: "/", manage: "/account" },
    kinds: Object.fromEntries(KINDS.map((kind) => [kind, templateKey(kind)])),
    // Every mail is about a place, a class or money the person has: service mail, never stopped by the do-not-email
    // list (a class change must reach the student).
    classes: Object.fromEntries(KINDS.map((kind) => [kind, "service"])),
    producers: PRODUCERS,
  };
}

/** The school's own address, which a reply reaches. */
export const REPLY_TO = setting("email");
