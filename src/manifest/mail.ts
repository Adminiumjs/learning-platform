/**
 * The school's e-mails (P6): the `outbox` table is the outbox, one row per mail, and Adminium sends each row.
 *
 * A kind is queued by a producer that hears a row being written (Adminium 0.4.0-rc.17's `outbox.producers`, at most
 * 32), and goes to one person: the row's own person, or, through `each` (LA19), every person a class, a course or a
 * link reaches. The kinds and who hears what:
 *
 *   enrolled              a place in a course begins (any way in); a bought one carries its start-now record (B1)
 *   withdrawal_received   a withdrawal is written: what, when, and the refund deadline (B3)
 *   withdrawal_outcome    a withdrawal is refunded or refused (B4)
 *   course_changes        the school gives notice that a sold course changes: each active learner, the 30 days (B5)
 *   member_*              plan 90's seven, on the member row Adminium writes (M1–M7)
 *   lessons_opened        a class's release: each member, on the morning of the day it opens (L1)
 *   class_changed         a timetable change: each member, and each member's guardians (L3)
 *   recording_up          a session's recording: each member of the class (L4)
 *   graded                a grade is released to the student (L7)
 *   answered              a question is marked answered: its asker (L9)
 *   announcement          an announcement: each member of its class, course or year (L10)
 *   certificate           a certificate is issued (L11), and `certificate_revoked` when it is revoked (T18)
 *   report_card           a report card is published: the student and their guardians (K1)
 *   absence               a student is marked absent: their guardians (K2)
 *   guardian_invite       a guardian link the office or the student starts: the guardian, with a sign-in link (K3)
 *   approval_asked        a minor asks to buy: their guardian (K5)
 *   seat_invite           a seat is given: the address the buyer typed (K6)
 *   waiting_place         a waiting-list place is offered (K8)
 *   application_received  an application arrives, and `application_decided` when it is decided (K9, K10)
 *   post_hidden           the class's teachers hide a post: its author, with the reason (T5)
 *
 * Not this app's to send: the sign-in code (Adminium's, A1), a payment's receipt (Adminium's payable receipt, B2),
 * invoices and credit notes (the Invoices add-on's, B6, K7), a payout (the Earnings add-on's, T6). Waiting on the
 * engine (`MAIL_WAITS`): mails by the clock or to staff, and the kinds past the 32 producers.
 */
import { setting } from "./columns.ts";

/** Each kind and how the office's list names it (the outbox's `kind` column). */
export const MAIL_KINDS = {
  enrolled: "Enrolled",
  withdrawal_received: "Withdrawal received",
  withdrawal_outcome: "Withdrawal outcome",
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
  approval_asked: "Approval asked",
  seat_invite: "Seat invitation",
  waiting_place: "Waiting-list place",
  application_received: "Application received",
  application_decided: "Application decided",
  post_hidden: "Post hidden",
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

/** Every producer the school's mails need (LA44 switches the ones on deletable tables on; `PRODUCERS` is what ships). */
export const ALL_PRODUCERS = [
  // Buying.
  { kind: "enrolled", link: col("enrolment"), ...onCreate("enrolments", { column: "way", in: ["free", "paid", "parts", "bundle", "membership", "credit", "seat"] }) },
  { kind: "withdrawal_received", link: col("withdrawal"), ...onCreate("withdrawals") },
  { kind: "withdrawal_outcome", link: col("withdrawal"), ...onMove("withdrawals", "state", ["refunded", "refused"]) },
  // §327r: the notice, to each learner whose place is running, once per notice.
  { kind: "course_changes", link: col("course"), onChange: { table: "courses", columns: ["change_notice_at"], changed: true, where: { column: "change_notice_at", isNull: false } }, repeat: true, ...each("id", LEARNERS) },
  ...MEMBER_PRODUCERS,
  // Learning.
  { kind: "lessons_opened", link: col("release"), ...onCreate("class_releases"), due: { date: "opens_at", days: 0, at: "08:00" }, ...each("class_id", MEMBERS) },
  { kind: "class_changed", link: col("change"), ...onCreate("timetable_changes"), ...each("class_id", MEMBERS) },
  { kind: "class_changed", link: col("change"), ...onCreate("timetable_changes"), ...each("class_id", MEMBERS, GUARDIANS) },
  { kind: "recording_up", link: col("recording"), ...onCreate("recordings"), ...each("class_id", MEMBERS) },
  { kind: "graded", link: col("grade"), ...onMove("grades", "released", true) },
  { kind: "answered", link: col("post"), onChange: { table: "posts", columns: ["answered_at"], changed: true, where: { column: "answered_at", isNull: false } } },
  { kind: "announcement", link: col("announcement"), ...onCreate("announcements", { column: "audience", eq: "class" }), ...each("class_id", MEMBERS) },
  { kind: "announcement", link: col("announcement"), ...onCreate("announcements", { column: "audience", eq: "course" }), ...each("course_id", LEARNERS) },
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
  {
    kind: "guardian_invite",
    link: col("guardian_link"),
    ...onCreate("guardian_links", [{ column: "state", eq: "invited" }, { column: "started_by", in: ["office", "student"] }]),
    ...each("id", { table: "guardian_links", from: "id", to: "guardian_id" }),
  },
  { kind: "approval_asked", link: col("approval"), ...onCreate("approvals", { column: "state", eq: "waiting" }), ...each("id", { table: "approvals", from: "id", to: "asked_guardian_id" }) },
  // The buyer types the holder's address: the mail goes there, capped (anyone may type an address).
  { kind: "seat_invite", link: col("seat_holder"), ...onCreate("seat_holders"), recipient: { column: "email" }, dailyCap: 200 },
  { kind: "waiting_place", link: col("waiting"), ...onMove("waiting_list", "state", "offered"), repeat: true },
  { kind: "application_received", link: col("application"), ...onCreate("applications", { column: "state", eq: "sent" }) },
  { kind: "application_decided", link: col("application"), ...onMove("applications", "state", ["accepted", "refused"]) },
  { kind: "post_hidden", link: col("post"), ...onMove("posts", "hidden", true, { column: "person_id", isNull: false }) },
] as const;

type Producer = (typeof ALL_PRODUCERS)[number];
/** The table a producer hears. */
export const sourceOf = (p: Producer): string => ("onCreate" in p ? p.onCreate.table : "onChange" in p ? p.onChange.table : p.before.table);

/**
 * The tables some role of this app deletes rows of (`roles.ts`: a teacher's undo, the office removing a change). An
 * outbox row's link to such a row has no delete action, and Adminium 0.4.0-rc.17 lets go of it only for a table with
 * an `onDelete` producer, so a mail about the row would make its removal fail. Until LA44 (every link lets go of a row
 * removed through Adminium), these tables queue no mail; `mail.test.ts` holds this list to the roles.
 */
export const DELETABLE = new Set([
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

/** The producers this release ships: those on tables no role deletes. */
export const PRODUCERS = ALL_PRODUCERS.filter((p) => !DELETABLE.has(sourceOf(p)));

/** Mails that wait on the engine, by the ask that brings them (filed with plan 92's orchestrator in T17). */
export const MAIL_WAITS = {
  /** An outbox link that lets go of a row removed through Adminium (LA44): every mail about a row staff may delete. */
  LA44: [...new Set(ALL_PRODUCERS.filter((p) => DELETABLE.has(sourceOf(p))).map((p) => p.kind))],
  /** `outbox.producers` past 32 (LA40): the 33rd producer on. */
  LA40: ["peer_feedback (L8)", "saved_class_opens (L5)", "announcement guardians' copies (L10)"],
  /** `each` on a producer by the clock (LA41): one message to each member before a time. */
  LA41: ["class_tomorrow (L2)", "work_due (L6)", "guardian_week (K4, the Monday mail)"],
  /** A staff recipient through the app's own staff links (LA42): course_staff, class_staff. */
  LA42: ["questions_waiting (T1)", "to_grade (T2)", "post_reported (T3)", "course_reviewed (T4)", "office_digest (T7)"],
} as const;

/** The outbox section of the manifest. */
export function outbox() {
  return {
    table: "outbox",
    columns: { kind: "kind", status: "status", to: "to_address", language: "language", due: "due_at", sentAt: "sent_at", error: "error", repeatKey: "repeat_key" },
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
