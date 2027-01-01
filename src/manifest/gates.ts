/**
 * What a learner reads because they hold a course (plan 92 §4.2, LA1–LA3; Adminium 0.4.0-rc.16 and later).
 *
 * One gated entry per table a gate opens: the lessons and the course itself. Every other row a holder reads (a
 * lesson's media, their progress and notes on it) is held THROUGH the lesson (`holds.via`), so the gate is written
 * once. A learner holds a course while any way in says so (an OR of the sources):
 *
 *   - an enrolment of their own, active, not past its end, outside a class (paid, free, office, import, and a
 *     programme's: the office enrols an accepted applicant, since an application is the learner's own write);
 *   - a bundle they bought, paid or being paid in parts, through the bundle's courses;
 *   - a membership credit spent, not recalled, while the membership it came from is their own and current (M9);
 *   - a plan's course (all courses, or its collection) opened through the enrol door, while that membership is
 *     their own and current (LA60);
 *   - a place in a class they have not left: each lesson once the class's own release has come;
 *   - a company seat they took and still hold, while the purchase is open.
 *
 * And a lesson whose prerequisite is not complete stays shut (`requires`). A lesson opens at its `opens_at` (LA2).
 *
 * D43: every column these sources read is written by Adminium, a payment, a membership or staff who hold the source
 * door (`holds:@:enrol`, `roles.ts`); the install refuses a public entry that writes one (the contract proves it).
 * D52: a guardian's session and a token's session hold nothing here: no entry below says `guardian`.
 */
import { WAYS } from "./tables/access.ts";

/** The ways in whose own row opens the course (a credit, a bundle's purchase, a seat): never their enrolment row. */
const HELD_ELSEWHERE = new Set(["credit", "bundle", "seat", "membership"]);

const held = () => ({ claimedBy: { table: "people", column: "person_id" }, level: "verified", holds: { via: { column: "lesson_id", table: "lessons" }, changes: true } }) as const;

/** The ways into a course, each a row source of the gate; `row` is the gated row's column that names the course. */
export function courseSources(row: "course_id" | "id") {
  return [
    // A way in that left its own enrolment (paid, free, office, import, a programme's): active and not past its end. A
    // credit's, a bundle's and a seat's enrolment are left out (T19a F8): the credit, the purchase and the seat below
    // open those courses, and close them when the membership, the purchase or the seat ends.
    {
      table: "enrolments",
      by: "person_id",
      where: [
        { column: "state", in: ["active"] },
        { column: "way", in: Object.keys(WAYS).filter((way) => !HELD_ELSEWHERE.has(way)) },
        // A bought course's purchase still paid: a refund or a withdrawal closes it (S5, D55).
        { column: "purchase_open", in: [1] },
        { column: "class_id", empty: true },
        { column: "ends_at", notBefore: "now", orEmpty: true },
      ],
      match: { column: "course_id", row },
    },
    // A plan's course (LA60): the enrolment the enrol door wrote for a membership whose plan opens it, while that
    // membership is the person's own and current. A member who stops paying loses the course at once; progress stays.
    {
      table: "enrolments",
      by: "person_id",
      where: [
        { column: "state", in: ["active"] },
        { column: "way", in: ["membership"] },
        { column: "membership_id", member: { table: "memberships" } },
      ],
      match: { column: "course_id", row },
    },
    // A bundle bought (D59): each of its courses while the purchase is paid or being paid in parts. Its learner's, or
    // its buyer's when it names no learner (bought on the school's pages).
    ...[
      { by: "learner_id", where: [{ column: "learner_id", empty: false }] },
      { by: "buyer_id", where: [{ column: "learner_id", empty: true }] },
    ].map((one) => ({
      table: "purchases",
      by: one.by,
      // Paid: a payment stamps `paid_at`, which no page writes (so a purchase a page made opens nothing until paid).
      where: [{ column: "state", in: ["paid", "part_paid"] }, { column: "paid_at", empty: false }, ...one.where],
      match: { column: "offer_id", row, through: [{ table: "offer_courses", from: "offer_id", to: "course_id" }] },
    })),
    // A membership credit (Q14, M9, D35): until recalled, while the membership it came from is the person's and current.
    {
      table: "course_unlocks",
      by: "person_id",
      where: [
        { column: "recalled_at", empty: true },
        { column: "membership_id", member: { table: "memberships" } },
      ],
      match: { column: "course_id", row },
    },
    // A company seat (LA6, D41): taken and not given back, while the purchase is open; the seat's offer names its
    // course, or its courses when it is a bundle.
    ...[
      { table: "offers", from: "id", to: "course_id" },
      { table: "offer_courses", from: "offer_id", to: "course_id" },
    ].map((last) => ({
      table: "seat_holders",
      by: "person_id",
      where: [
        { column: "accepted_at", empty: false },
        { column: "removed_at", empty: true },
      ],
      match: { column: "seat_id", row, through: [{ table: "seats", from: "id", to: "offer_id", where: [{ column: "state", in: ["open"] }] }, last] },
    })),
  ];
}

/**
 * A place in a class that opens what the class holds: not left, and no fee that pauses access past its due day (D38).
 * Paid, the fee drops out and the place opens again at once; nothing of the student's work is touched.
 */
const IN_PLACE = [
  { column: "left_on", empty: true },
  { column: "fee_due_on", notBefore: "today", orEmpty: true },
];

/** A class's lessons (LA1 per-class release): each once the class's own release has come, while the learner is in it. */
const CLASS_RELEASE = {
  table: "class_members",
  by: "person_id",
  where: IN_PLACE,
  match: { column: "class_id", row: "id", through: [{ table: "class_releases", from: "class_id", to: "lesson_id", where: [{ column: "opens_at", notAfter: "now" }] }] },
};

/** The earlier lesson finished first (`lesson_prerequisites`): Adminium stamps it, by how that lesson is finished. */
const PREREQUISITES = {
  table: "lesson_prerequisites",
  column: "lesson_id",
  row: "id",
  needs: "needs_lesson_id",
  done: { table: "progress", by: "person_id", column: "lesson_id", where: [{ column: "completed_at", empty: false }] },
};

export const LESSON_GATE = { rows: [...courseSources("course_id"), CLASS_RELEASE], requires: [PREREQUISITES] };

/**
 * The courses a learner holds (LA35): every way into a course, and a place in one of its classes they have not left.
 * The course's own rows (its talk, rooms, work and rubrics) are held through this entry (`holds.via.entry: "held"`), so
 * the gate is written once.
 */
export const HELD_COURSES = {
  rows: [
    ...courseSources("id"),
    { table: "class_members", by: "person_id", where: IN_PLACE, match: { column: "class_id", row: "id", through: [{ table: "classes", from: "id", to: "course_id" }] } },
  ],
};
/** A row of a course the learner holds (LA35). */
export const heldBy = (column = "course_id") => ({ level: "verified", holds: { via: { column, table: "courses", entry: "held" } } }) as const;

export const GATED_ACCESS = [
  // S8: the lessons of a course the learner holds, opened on their day.
  {
    table: "lessons",
    methods: ["GET"],
    select: ["id", "course_id", "module_id", "title", "position", "kind", "body", "minutes", "preview", "opens_at", "needs_check", "finish"],
    filters: [{ column: "opens_at", op: "not-after-now", orEmpty: true }],
    level: "verified",
    holds: LESSON_GATE,
  },
  // S8's video, audio, captions and files: played by a signed link the server hands out (LA3), never a raw path.
  {
    table: "lesson_media",
    methods: ["GET"],
    select: ["id", "lesson_id", "kind", "file", "link", "captions_language", "seconds", "position"],
    level: "verified",
    holds: { via: { column: "lesson_id", table: "lessons" } },
    media: ["file"],
  },
  // S8: where the learner is in a lesson, and their own tick (D46). Completion is the server's stamp, never written here.
  {
    table: "progress",
    methods: ["GET", "POST", "PATCH"],
    select: ["id", "course_id", "lesson_id", "seconds", "position", "marked_done_at", "completed_at", "seen_at", "done", "finish", "minutes", "finish_now", "minutes_now"],
    writable: ["lesson_id", "seconds", "position", "marked_done_at", "seen_at", "facts_asked_at"],
    // The time on a lesson is the server's measure (LA48, T19b A7): a save asks for a number, and gets at most what it
    // held plus the seconds since it was last counted; a new row starts at nought.
    measured: { column: "seconds", at: "counted_at" },
    ...held(),
  },
  // S8 "My notes": the learner's own, on a lesson they hold.
  {
    table: "notes",
    // A browser deletes nothing here: a note taken back keeps its row, emptied and marked (`removed_at`).
    methods: ["GET", "POST", "PATCH"],
    select: ["id", "lesson_id", "at_second", "body", "created_at", "removed_at"],
    writable: ["lesson_id", "at_second", "body", "removed_at"],
    ...held(),
  },
];

/** A class the learner is in and has not left: the gate of its sessions (S15, S16, D24). */
const IN_CLASS = { rows: [{ table: "class_members", by: "person_id", where: IN_PLACE, match: { column: "class_id", row: "class_id" } }] };

export const CLASS_ACCESS = [
  // S15, S16: the sessions of the learner's classes; the code is never shown, filtered or searched (LA20).
  {
    table: "sessions",
    methods: ["GET"],
    select: ["id", "class_id", "course_id", "lesson_id", "n", "title", "starts_at", "ends_at", "meeting_link", "recorded", "state"],
    level: "verified",
    holds: IN_CLASS,
  },
  // D19: a class's recording, watched by its members through a signed link (LA3) until its day (LA22).
  {
    table: "recordings",
    methods: ["GET"],
    select: ["id", "session_id", "class_id", "kind", "link", "file", "remove_on"],
    level: "verified",
    holds: { via: { column: "session_id", table: "sessions" } },
    media: ["file"],
  },
  // S16 "I'm here": the code the teacher shows, typed while it is open (LA20); only a member of the session's class
  // marks themself present (held through the session), once (one row per session and student).
  {
    table: "attendance",
    methods: ["POST"],
    select: ["id", "session_id", "mark", "by", "recorded_notice_at"],
    writable: ["session_id"],
    defaults: { by: "code", mark: "present" },
    claimedBy: { table: "people", column: "person_id" },
    level: "verified",
    holds: { via: { column: "session_id", table: "sessions" } },
    sessionCode: { table: "sessions", link: "session_id", column: "code", opened: "code_opened_at", minutes: 15 },
  },
];
