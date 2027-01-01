/**
 * Access and talk (plan 92 §7): what each person holds and how far they are,
 * and the course's conversations.
 *
 * Access rules:
 *   - D43: a gate's source row is written only by the engine, the payments
 *     engine or staff with an enrol right, never by the student. `way` says
 *     which way in the row is; `written_by` says who wrote it, set by the
 *     server (slice 6) and checked by LA1's install check.
 *   - D35: a recalled credit closes its course at once; progress is kept and
 *     comes back if it opens again.
 *   - D39: a minor's purchase waits for the guardian's approval and start-now
 *     tick, before any charge (`approvals`).
 *   - D41/LA6: company seats open on a paid invoice; a seat moves at most once
 *     a period.
 *   - D46: completed = time on the lesson or a passed check; mark-done alone
 *     counts for progress, never for money.
 *
 * Talk rules:
 *   - D17: no messages between students; study rooms are class spaces the
 *     teacher sees; staff messages to a minor copy the guardian or the office.
 *   - D18: report and take-down, rate-limited; the reporter is never named to
 *     the author.
 */
import { at, bool, choice, createdAt, fk, id, int, opt, stampNow, table, text, type Column, type Table } from "../columns.ts";
import { l } from "../labels.ts";

function longText(ref: string, label: string, nullable = true): Column {
  return { ref, type: "text", label: l(label), ...(nullable ? opt : {}) };
}
function staffColumn(ref: string, label: string): Column {
  return { ref, type: "text", maxLength: 64, nullable: true, label: l(label), rules: { staff: true } };
}

/** Every way into a course that leaves a row (plan §4.2); an open course leaves none. */
export const WAYS = {
  free: "Free with sign-up",
  paid: "Paid once",
  parts: "Paying in parts",
  bundle: "In a bundle",
  membership: "Membership",
  credit: "A membership credit",
  programme: "In a programme",
  seat: "Company seat",
  office: "Enrolled by the office",
  import: "Imported",
};

/** The ways in whose own row opens the course. A credit, a bundle's purchase, a seat and a membership open theirs themselves. */
export const OPENED_ELSEWHERE: readonly string[] = ["credit", "bundle", "seat", "membership"];
const OPENED_HERE = Object.keys(WAYS).filter((way) => !OPENED_ELSEWHERE.includes(way));

/**
 * WHAT WAS PAID FOR AN ENROLMENT, AGAINST WHAT HAD CLOSED IT, by their moments alone.
 *
 * `HELD` is paid for and not given back now. A payment opens again what was closed before it, never what the school closes
 * after: so a dispute that is won opens nothing the school ended meanwhile. And a place that only a payment opened again
 * is theirs while one holds: money given back, it closes again.
 */
const HELD = [
  { at: "bought_at", some: { gt: [{ coalesce: ["bought", 0] }, 0] } },
  { at: "parts_paid_at", some: { gt: [{ coalesce: ["bought_in_parts", 0] }, 0] } },
];
/** Both moments are there, and the second is not before the first. */
const since = (first: string, second: string) => ({ gte: [{ coalesce: [{ hoursBetween: [first, second] }, -1] }, 0] });
/** That it is so, as a column holds it. */
const yes = (when: unknown) => ({ formula: { if: [when, 1, 0] } });
/** Ten years, less a day for the clocks: how far on `enrolment-rules.ts` moves a last day. */
const MOVED_ON = 3649 * 24;

export const ENROLMENTS: Table = table(
  "enrolments",
  "Enrolment",
  "Enrolments",
  [
    id,
    createdAt,
    fk("person_id", "people", "Student"),
    fk("course_id", "courses", "Course"),
    fk("class_id", "classes", "Class", true),
    choice("way", "Way in", WAYS),
    // The purchase, seat or approval the enrolment came from, when it came from one.
    fk("purchase_id", "purchases", "Purchase", true),
    // A bought course stays open while its purchase is paid (or being paid in parts): refunded, withdrawn or disputed,
    // the course closes, its progress kept, until it is bought again. One with no purchase is open by its own state.
    text("purchase_state", 20, "Purchase status", { ...opt, rules: { copy: { via: "purchase_id", from: "state", mode: "always", follow: true } } }),
    // One enrolment for a person and a course, however often they buy it: what they have paid for and not been given
    // back, a purchase or every part of one, whichever way this row was made.
    int("bought", "Paid purchases of it", { default: 0, rules: { rollup: { from: "purchases", via: "course_enrolment_id", count: true, where: { column: "opens", eq: 1 } } } }),
    int("bought_in_parts", "Paid in parts, every part", { default: 0, rules: { rollup: { from: "memberships", via: "course_enrolment_id", count: true, where: { column: "parts_kept", eq: 1 } } } }),
    at("bought_at", "Last paid", { ...opt, rules: { rollup: { from: "purchases", via: "course_enrolment_id", latest: { of: "first_paid_at", by: "first_paid_at" }, where: { column: "opens", eq: 1 } } } }),
    at("parts_paid_at", "Last part paid", { ...opt, rules: { rollup: { from: "memberships", via: "course_enrolment_id", latest: { of: "parts_kept_at", by: "parts_kept_at" }, where: { column: "parts_kept", eq: 1 } } } }),
    int("is_bought", "Bought", { rules: yes({ gt: [{ add: [{ coalesce: ["bought", 0] }, { coalesce: ["bought_in_parts", 0] }] }, 0] }) }),
    // Bought after the school had ended or paused it: open at once, and running again a moment later
    // (`enrolment-rules.ts`). A moment nobody kept (closed by an older version) was before any payment counted here.
    int("bought_since_shut", "Bought after it was ended or paused", {
      rules: {
        announce: true,
        ...yes({
          or: [["ended", "ended_at"] as const, ["paused", "paused_at"] as const].flatMap(([state, shut]) =>
            HELD.flatMap((paid) => [{ and: [{ eq: ["state", state] }, since(shut, paid.at)] }, { and: [{ eq: ["state", state] }, { isNull: shut }, paid.some] }]),
          ),
        }),
      },
    }),
    // The same, whether it runs again by now or not: paid since the school had last ended it or, never ended, paused it.
    int("held_since_shut", "Paid for since it was ended or paused", {
      rules: yes({
        or: HELD.flatMap((paid) => [
          since("ended_at", paid.at),
          { and: [{ isNull: "ended_at" }, since("paused_at", paid.at)] },
          { and: [{ isNull: "ended_at" }, { isNull: "paused_at" }, paid.some] },
        ]),
      }),
    }),
    // Bought after the day it ended on: that day is kept here, and moved on (`enrolment-rules.ts`).
    int("bought_since_end", "Bought after its last day", { rules: { announce: true, ...yes({ or: HELD.map((paid) => since("ends_at", paid.at)) }) } }),
    at("school_end", "Last day before it was bought", { ...opt, rules: { stamp: { set: { copy: "ends_at" }, on: { column: "bought_since_end", values: [1] } } } }),
    // Running only because it was bought after the school had closed it. Ended and opened again by the school, it is
    // the school's place once more; so is one the school gives another last day, or none.
    at("reopened_at", "Open again since it was bought", { ...opt, rules: stampNow("bought_since_shut", [1]) }),
    int("reopened", "Open again because it was bought", {
      rules: yes({
        or: [
          { eq: ["bought_since_shut", 1] },
          since("ended_at", "reopened_at"),
          { and: [{ isNull: "ended_at" }, since("paused_at", "reopened_at")] },
          { and: [{ isNull: "ended_at" }, { isNull: "paused_at" }, since("created_at", "reopened_at")] },
        ],
      }),
    }),
    int("past_its_end", "Past its last day because it was bought", {
      rules: yes({ or: [{ eq: ["bought_since_end", 1] }, { and: [since("school_end", "ends_at"), since("ends_at", "school_end")] }, { gte: [{ coalesce: [{ hoursBetween: ["school_end", "ends_at"] }, 0] }, MOVED_ON] }] }),
    }),
    int("purchase_open", "Purchase holds", {
      rules: yes({
        and: [
          { or: [{ isNull: "purchase_id" }, { eq: ["purchase_state", "paid"] }, { eq: ["purchase_state", "part_paid"] }, { eq: ["is_bought", 1] }] },
          { or: [{ neq: ["reopened", 1] }, { eq: ["held_since_shut", 1] }] },
          { or: [{ neq: ["past_its_end", 1] }, { eq: ["bought_since_end", 1] }, ...HELD.map((paid) => since("school_end", paid.at))] },
        ],
      }),
    }),
    // What the gate asks (`gates.ts`): running, or bought since it was closed; and a way in of its own whose purchase
    // holds, outside a class, or the course paid for, whoever let them in before.
    int("opens_alone", "Opens its course", {
      rules: yes({
        and: [
          { or: [{ eq: ["state", "active"] }, { eq: ["bought_since_shut", 1] }] },
          { eq: ["purchase_open", 1] },
          { or: [{ eq: ["is_bought", 1] }, { and: [{ or: OPENED_HERE.map((way) => ({ eq: ["way", way] })) }, { isNull: "class_id" }] }] },
        ],
      }),
    }),
    fk("seat_holder_id", "seat_holders", "Seat", true),
    // The membership whose plan opened it (LA60): written by Adminium's enrol door, never by a browser; the course
    // stays open only while that membership is current, and ending it closes the course (progress kept).
    fk("membership_id", "memberships", "Membership", true),
    // Who wrote the row (D43): the server sets it; a student never writes a gate's source.
    choice("written_by", "Written by", { engine: "Adminium", payments: "A payment", membership: "A membership", staff: "Staff" }, { default: "staff" }),
    at("starts_at", "From"),
    // Empty = while the school offers the course, for at least its years (Q25 A); a part-paid or credit enrolment ends.
    at("ends_at", "Until", opt),
    choice("state", "Status", { active: "Active", paused: "Paused", ended: "Ended" }, { default: "active", tones: { active: "pos", paused: "warn", ended: "neutral" } }),
    choice("ended_why", "Ended because", {
      refunded: "Refunded",
      withdrawn: "Withdrawn",
      membership_ended: "Membership ended",
      dispute_lost: "A payment dispute was lost",
      removed: "Removed by the school",
      retired: "The course was retired",
    }, opt),
    at("ended_at", "Ended", { ...opt, rules: stampNow("state", ["ended"]) }),
    at("paused_at", "Paused", { ...opt, rules: stampNow("state", ["paused"]) }),
    // How far the learner is: Adminium counts the lessons they finished, on the progress rows it
    // links to this enrolment by person and course; nobody writes it.
    int("lessons_done", "Lessons completed", { default: 0, rules: { rollup: { from: "progress", via: "enrolment_id", count: true, where: { column: "done", eq: 1 } } } }),
    // How many the course has now: a lesson added, moved or taken away moves it on every enrolment in the same save.
    int("lessons_of", "Lessons", { default: 0, rules: { copy: { via: "course_id", from: "lessons", mode: "always", follow: true } } }),
    // The live sessions had on it (present or late), counted by Adminium from the attendance it matches.
    int("sessions_had", "Sessions had", { default: 0, rules: { rollup: { from: "attendance", via: "enrolment_id", sum: "had" } } }),
    // Complete once every lesson of a course that has lessons is done: worked out by Adminium in the write that moves
    // `lessons_done`. Announced (LA53): its settled move is heard (the stamp below) when the count moves it.
    int("complete", "Complete", {
      rules: { announce: true, formula: { if: [{ and: [{ gt: [{ coalesce: ["lessons_of", 0] }, 0] }, { gte: [{ coalesce: ["lessons_done", 0] }, { coalesce: ["lessons_of", 0] }] }] }, 1, 0] } },
    }),
    at("completed_at", "Completed", { ...opt, rules: stampNow("complete", [1]) }),
    // Still theirs: not ended, and what was paid for it not given back. Nobody else is given a certificate.
    int("stands", "Still theirs", { rules: { formula: { if: [{ and: [{ neq: ["state", "ended"] }, { eq: ["purchase_open", 1] }] }, 1, 0] } } }),
    bool("gives_certificate", "Its course gives certificates", false, { rules: { copy: { via: "course_id", from: "certificate_on", mode: "always", follow: true } } }),
    bool("needs_check", "Needs a passed check", false, { rules: { copy: { via: "course_id", from: "certificate_needs_check", mode: "always", follow: true } } }),
    // Whether a lesson finished now earns the certificate: read once, right after the learner finishes one
    // (`enrolment-rules.ts`), and by nothing else.
    int("earns", "A lesson finished now earns the certificate", {
      rules: { formula: { if: [{ and: [{ eq: ["complete", 1] }, { eq: ["stands", 1] }, { eq: ["gives_certificate", true] }, { neq: ["needs_check", true] }] }, 1, 0] } },
    }),
    int("earned", "Lessons that earned it", { default: 0, rules: { rollup: { from: "progress", via: "enrolment_id", count: true, where: { column: "earned", eq: 1 } } } }),
    // A certificate by hand: a yes written by the head, or by a teacher on their own course, with who said it.
    bool("certify_asked", "Certificate given by the school", false, { rules: { changes: [{ to: [true], while: { column: "stands", in: [1] } }] } }),
    text("certified_by", 120, "Given by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "certify_asked", values: [true] } } } }),
    // What makes the certificate (`issues.ts`): 1 once the learner has earned it by a lesson of their own, 2 when the
    // school gives it. The course's own changes move neither: a lesson added, moved or taken away, certificates switched
    // on, a check no longer needed. Who had finished before waits for the school's yes. Announced, as `complete` is.
    int("certify", "Certificate due", {
      rules: {
        announce: true,
        formula: { if: [{ neq: ["stands", 1] }, 0, { if: [{ eq: ["certify_asked", true] }, 2, { if: [{ gt: [{ coalesce: ["earned", 0] }, 0] }, 1, 0] }] }] },
      },
    }),
  ],
  { unique: [["person_id", "course_id"]] },
);

/** A membership credit spent on a course (Q14, M9, D35): valid only against the person's own current membership. */
export const COURSE_UNLOCKS: Table = table(
  "course_unlocks",
  "Credit unlock",
  "Credit unlocks",
  [
    id,
    createdAt,
    fk("person_id", "people", "Member"),
    fk("course_id", "courses", "Course"),
    // The membership the credit came from (Adminium's memberships, rc.13).
    fk("membership_id", "memberships", "Membership"),
    // The credit's month; for a course paid in parts (D36) its unlock while the parts are being paid (`issues.ts`).
    text("period", 7, "Credit month", { rules: { validation: { minLength: 7, maxLength: 7 } } }),
    choice("kind", "Kind", { credit: "A membership credit", parts: "A course paid in parts" }, { default: "credit" }),
    at("recalled_at", "Recalled", opt),
  ],
  { unique: [["person_id", "course_id", "period"]] },
);

/** Company seats (LA6, D41, D60): bought by one person for a company, held by others. */
export const SEATS: Table = table(
  "seats",
  "Seat purchase",
  "Seat purchases",
  [
    id,
    createdAt,
    fk("buyer_id", "people", "Bought by"),
    fk("offer_id", "offers", "Offer"),
    text("company", 140, "Company"),
    text("vat_number", 20, "VAT number", opt),
    text("company_country", 2, "Company country", opt),
    int("count", "Seats"),
    // Opened by the invoice's paid state (D41); the invoice is the Invoices add-on's (slice 5).
    int("invoice_id", "Invoice", opt),
    at("opened_at", "Opened", opt),
    choice("state", "Status", { waiting: "Waiting for payment", open: "Open", ended: "Ended" }, { default: "waiting", tones: { waiting: "warn", open: "pos", ended: "neutral" } }),
  ],
  { keyField: "company" },
);

export const SEAT_HOLDERS: Table = table(
  "seat_holders",
  "Seat holder",
  "Seat holders",
  [
    id,
    createdAt,
    fk("seat_id", "seats", "Seat purchase"),
    fk("person_id", "people", "Holder", true),
    text("email", 254, "E-mail", { semantic: "email", rules: { validation: { format: "email" }, normalize: "email" } }),
    // In the invitation's link: with it the person invited makes their account, where a stranger may not.
    text("code", 24, "Invitation's code", { ...opt, unique: true, rules: { code: { length: 16 } } }),
    at("invited_at", "Invited", opt),
    at("accepted_at", "Accepted", opt),
    at("removed_at", "Removed", opt),
    // A seat moves at most once a period (LA6).
    at("moved_at", "Moved", opt),
  ],
);

export const WAITING_LIST: Table = table(
  "waiting_list",
  "Waiting-list place",
  "Waiting list",
  [
    id,
    createdAt,
    fk("course_id", "courses", "Course"),
    fk("class_id", "classes", "Class", true),
    fk("person_id", "people", "Person"),
    choice("state", "Status", { waiting: "Waiting", offered: "Offered a place", taken: "Took the place", left: "Left" }, {
      default: "waiting",
      tones: { waiting: "info", offered: "warn", taken: "pos", left: "neutral" },
    }),
    at("offered_at", "Offered", opt),
    at("offer_ends_at", "Offer ends", opt),
  ],
  { unique: [["course_id", "person_id"]] },
);

export const SAVED_COURSES: Table = table(
  "saved_courses",
  "Saved course",
  "Saved courses",
  // Unsaving keeps the row and clears `saved` (a browser deletes nothing), so saving again is the same row.
  [id, createdAt, fk("person_id", "people", "Person"), fk("course_id", "courses", "Course"), bool("saved", "Saved", true)],
  { unique: [["person_id", "course_id"]] },
);

/** The lesson's length and how it is finished, as last read from it; one never read is finished by watching. */
const LENGTH = { coalesce: [{ coalesce: ["minutes_now", "minutes"] }, 0] };
const FINISH = { coalesce: [{ coalesce: ["finish_now", "finish"] }, 1] };

/** How far one student is in one lesson (D46, LA3's resume position, saved in batches). */
export const PROGRESS: Table = table(
  "progress",
  "Lesson progress",
  "Lesson progress",
  [
    id,
    fk("person_id", "people", "Student"),
    // The lesson's course, copied by Adminium: a learner names the lesson, never the course.
    fk("course_id", "courses", "Course", false, { rules: { copy: { via: "lesson_id", from: "course_id" } } }),
    fk("lesson_id", "lessons", "Lesson"),
    // The enrolment it counts for (LA38): matched by Adminium by person and course, never named by a browser. A bundle's
    // or a seat's holder has no enrolment row: their progress stays unlinked, and is the course's still.
    fk("enrolment_id", "enrolments", "Enrolment", true, { rules: { linkBy: { table: "enrolments", on: [{ column: "person_id", equals: "person_id" }, { column: "course_id", equals: "course_id" }] } } }),
    int("seconds", "Time on it (seconds)", { default: 0, rules: { validation: { min: 0, max: 86400 } } }),
    int("position", "Resume at (seconds)", { default: 0, rules: { validation: { min: 0, max: 86400 } } }),
    // The student's own tick: it finishes a lesson with no film and no check, and never counts for money.
    at("marked_done_at", "Marked done", opt),
    // The lesson's length and how it is finished (`lessons.finish`), taken from it when the row is made; and taken again
    // when its page finds the lesson changed since (`progress.ts`): its film's length set at last, a check added.
    int("minutes", "Lesson length (minutes)", { ...opt, rules: { copy: { via: "lesson_id", from: "minutes" } } }),
    int("finish", "How it is finished", { ...opt, rules: { copy: { via: "lesson_id", from: "finish", mode: "always" } } }),
    at("facts_asked_at", "Lesson read again", opt),
    int("minutes_now", "Lesson length, read again (minutes)", opt),
    int("finish_now", "How it is finished, read again", opt),
    // Watched enough: seven tenths of the lesson's length (the school's default share). What a member month's money
    // counts, by the day it happened: never a tick.
    int("reached", "Watched enough", {
      rules: { formula: { if: [{ and: [{ gt: [LENGTH, 0] }, { gte: [{ coalesce: ["seconds", 0] }, { mul: [LENGTH, 42] }] }] }, 1, 0] } },
    }),
    at("reached_at", "Watched enough on", { ...opt, rules: stampNow("reached", [1]) }),
    int("checks_passed", "Checks passed", { default: 0, rules: { rollup: { from: "attempts", via: "progress_id", count: true, where: { column: "counts", eq: 1 } } } }),
    // Finished: its check passed; its film watched; or, for a lesson with neither, ticked (or read long enough).
    // Its default is for rows from before the column was there: a total counts by it, so no row may be without one.
    int("done", "Finished", {
      default: 0,
      rules: {
        announce: true,
        formula: {
          if: [
            { gte: [FINISH, 2] },
            { if: [{ gt: [{ coalesce: ["checks_passed", 0] }, 0] }, 1, 0] },
            { if: [{ eq: ["reached", 1] }, 1, { if: [{ lt: [FINISH, 1] }, { if: [{ isNull: "marked_done_at" }, 0, 1] }, 0] }] },
          ],
        },
      },
    }),
    // Stamped by the server the first time the lesson was finished: never written by a browser.
    at("completed_at", "Completed", { ...opt, rules: { stamp: { set: "now", on: [{ column: "done", values: [1] }, { column: "done_before", values: [true] }] } } }),
    // Finished before Adminium kept the day (a tick of an earlier version): the lesson that waits for it opens only once
    // there is one, so its learner's page asks, and this is written (`progress.ts`).
    bool("done_before", "Finished before its day was kept", false),
    // Written by Adminium only, right after the lesson was finished: 1 when it earned the certificate (`enrolment-rules.ts`).
    int("earned", "Earned the certificate", { default: 0 }),
    choice("completed_by", "Completed by", { time: "Time on the lesson", check: "A passed check" }, opt),
    at("seen_at", "Last seen", opt),
    // When the server last counted `seconds` (LA48, T19b A7): a save adds no more than the time since, never written.
    at("counted_at", "Time counted at", opt),
  ],
  { unique: [["person_id", "lesson_id"]] },
);

/**
 * A learner's own note on a lesson (S8 "My notes"), at a moment of its video.
 * Theirs alone: no staff role reads or writes it, and it goes with the account.
 */
export const NOTES: Table = table(
  "notes",
  "Lesson note",
  "Lesson notes",
  [
    id,
    createdAt,
    fk("person_id", "people", "Student"),
    fk("course_id", "courses", "Course", false, { rules: { copy: { via: "lesson_id", from: "course_id" } } }),
    fk("lesson_id", "lessons", "Lesson"),
    int("at_second", "At (seconds)", opt),
    longText("body", "Note", false),
    // Taken back by the learner (S8): the row stays, out of their list.
    at("removed_at", "Removed", opt),
  ],
);

/** A guardian's yes before a minor's purchase (D39): nothing is charged before it. */
export const APPROVALS: Table = table(
  "approvals",
  "Approval",
  "Approvals",
  [
    id,
    createdAt,
    fk("student_id", "people", "Student"),
    // The guardian the school notes as asked (D39). The student's page names nobody: the mail goes to every guardian of
    // an active link, and `guardian_id` is the one who answered.
    fk("asked_guardian_id", "people", "Asked of", true),
    // The guardian who answered: Adminium's stamp of a guardian's session, never written by anyone (LA10, LA45).
    fk("guardian_id", "people", "Guardian", true),
    fk("offer_id", "offers", "Offer", true),
    fk("course_id", "courses", "Course", true),
    choice("state", "Status", { waiting: "Waiting", approved: "Approved", refused: "Refused", expired: "Expired" }, {
      default: "waiting",
      tones: { waiting: "warn", approved: "pos", refused: "neutral", expired: "neutral" },
    }),
    // A guardian's yes buys, so it is held to the offer's days as a purchase is; a no is never held.
    at("decided_at", "Decided", {
      ...opt,
      rules: {
        ...stampNow("state", ["approved", "refused"]),
        notBefore: { column: "on_sale_from", via: "offer_id", when: [{ column: "state", eq: "approved" }] },
        notAfter: { column: "on_sale_until", via: "offer_id", when: [{ column: "state", eq: "approved" }] },
      },
    }),
    // The start-now tick (D13), given by the guardian before any charge.
    at("start_now_at", "Start-now agreed", opt),
  ],
  { module: "school" },
);

/** A student's move from one year to the next (promoted, repeating, leaving). */
export const YEAR_MOVES: Table = table(
  "year_moves",
  "Year move",
  "Year moves",
  [
    id,
    createdAt,
    fk("person_id", "people", "Student"),
    fk("from_year_id", "year_levels", "From", true),
    fk("to_year_id", "year_levels", "To", true),
    text("school_year", 9, "School year"),
    choice("kind", "Move", { promoted: "Promoted", repeats: "Repeats the year", left: "Left the school" }),
    staffColumn("decided_by", "Decided by"),
  ],
  { module: "school" },
);

// ── talk ────────────────────────────────────────────────────────────────────

/** A study room: a class space the teacher sees, with no private threads (D17). */
export const ROOMS: Table = table(
  "rooms",
  "Study room",
  "Study rooms",
  [
    id,
    createdAt,
    fk("class_id", "classes", "Class", true),
    fk("course_id", "courses", "Course"),
    text("name", 80, "Name"),
    bool("open", "Open", true),
    // The room's own meeting (S10 "Join the room's meeting").
    text("meeting_link", 500, "Meeting link", { ...opt, rules: { validation: { format: "url" } } }),
    // How many are in it (S10), counted by Adminium: a learner reads the number, never who.
    int("members", "Members", { default: 0, rules: { rollup: { from: "room_members", via: "room_id", count: true } } }),
  ],
  { keyField: "name" },
);

export const ROOM_MEMBERS: Table = table(
  "room_members",
  "Room member",
  "Room members",
  [id, fk("room_id", "rooms", "Room"), fk("person_id", "people", "Student")],
  { unique: [["room_id", "person_id"]] },
);

/** A question on a lesson, a class discussion or a room post, and its answers (`parent_id`). */
export const POSTS: Table = table(
  "posts",
  "Post",
  "Posts",
  [
    id,
    createdAt,
    fk("course_id", "courses", "Course"),
    fk("lesson_id", "lessons", "Lesson", true),
    fk("room_id", "rooms", "Room", true),
    fk("parent_id", "posts", "Answer to", true),
    fk("person_id", "people", "Written by", true),
    // The author's short name (LA39): a classmate (S9) and an instructor read it, never the person.
    text("author_name", 80, "Author's short name", { ...opt, rules: { copy: { via: "person_id", from: "short_name", mode: "always", follow: true } } }),
    staffColumn("staff_author", "Written by staff"),
    longText("body", "Text", false),
    bool("hidden", "Hidden", false),
    at("answered_at", "Answered", opt),
    // A learner's question still waiting for its answer (T1): a thread's first post in the course's talk, not hidden.
    int("waiting", "Waiting for an answer", {
      rules: { formula: { if: [{ and: [{ isNull: "parent_id" }, { isNull: "room_id" }, { isNull: "answered_at" }, { isNull: "staff_author" }, { eq: ["hidden", false] }] }, 1, 0] } },
    }),
  ],
);

/** A report about a post (D18): the reporter is never named to the author. */
export const REPORTS: Table = table(
  "reports",
  "Report",
  "Reports",
  [
    id,
    createdAt,
    fk("post_id", "posts", "Post"),
    fk("reporter_id", "people", "Reported by", true),
    choice("reason", "Reason", { off_topic: "Off-topic", rude: "Rude or hurtful", spam: "Spam", unsafe: "Unsafe", other: "Other" }),
    text("note", 500, "Note", opt),
    choice("state", "Status", { open: "Open", decided: "Decided" }, { default: "open", tones: { open: "warn", decided: "neutral" } }),
  ],
);

export const REPORT_DECISIONS: Table = table(
  "report_decisions",
  "Report decision",
  "Report decisions",
  [
    id,
    createdAt,
    fk("report_id", "reports", "Report", false, { unique: true }),
    // T19b A1: the report's post, so a teacher's own decisions are two links from them, not three.
    fk("post_id", "posts", "Post", true, { rules: { copy: { via: "report_id", from: "post_id", mode: "always" } } }),
    // Who reported it: a hold on them keeps the decision with the report (`record-classes.ts`).
    fk("reporter_id", "people", "Reported by", true, { rules: { copy: { via: "report_id", from: "reporter_id", mode: "always" } } }),
    choice("decision", "Decision", { kept: "Kept", hidden: "Hidden", removed: "Removed" }),
    text("reason", 300, "Reason given to the author", opt),
    staffColumn("decided_by", "Decided by"),
  ],
);

export const ANNOUNCEMENTS: Table = table(
  "announcements",
  "Announcement",
  "Announcements",
  [
    id,
    createdAt,
    choice("audience", "To", { everyone: "Everyone", course: "A course", class: "A class", year: "A year", guardians: "Guardians" }),
    fk("course_id", "courses", "Course", true),
    fk("class_id", "classes", "Class", true),
    fk("year_level_id", "year_levels", "Year", true),
    text("title", 140, "Title"),
    longText("body", "Text", false),
    at("sent_at", "Sent", opt),
    staffColumn("sent_by", "Sent by"),
  ],
  { keyField: "title" },
);

/** A conversation between one student (or guardian) and the school (D17: never between students). */
export const CONVERSATIONS: Table = table(
  "conversations",
  "Conversation",
  "Conversations",
  [
    id,
    createdAt,
    fk("person_id", "people", "With"),
    // The student's short name, kept in step with theirs (LA39): an instructor reads it, never the person (D50).
    text("student_name", 80, "Student's short name", { ...opt, rules: { copy: { via: "person_id", from: "short_name", mode: "always", follow: true } } }),
    fk("course_id", "courses", "Course", true),
    text("subject", 140, "Subject"),
    // A staff message to a minor copies the guardian or the office (D17, SP15).
    bool("copies_guardian", "Copies the guardian", false),
    choice("state", "Status", { open: "Open", closed: "Closed" }, { default: "open", tones: { open: "info", closed: "neutral" } }),
  ],
  { keyField: "subject" },
);

export const CONVERSATION_MESSAGES: Table = table(
  "conversation_messages",
  "Message",
  "Messages",
  [
    id,
    createdAt,
    fk("conversation_id", "conversations", "Conversation"),
    // Whose conversation it is: a hold on them keeps its messages too (`record-classes.ts`).
    fk("person_id", "people", "With", true, { rules: { copy: { via: "conversation_id", from: "person_id", mode: "always" } } }),
    choice("from", "From", { person: "The student or guardian", staff: "The school" }),
    staffColumn("staff_author", "Written by staff"),
    longText("body", "Text", false),
    at("read_at", "Read", opt),
  ],
);

/** Which course reviews (kept by Forms) a teacher has read. */
export const REVIEWS_SEEN: Table = table(
  "reviews_seen",
  "Review read",
  "Reviews read",
  [id, fk("course_id", "courses", "Course"), { ref: "response_id", type: "text", maxLength: 36, nullable: true, label: l("Review"), rules: { addOnLink: { addOn: "forms", table: "reviews" } } }, staffColumn("seen_by", "Read by"), createdAt],
);

export const ACCESS_TABLES: Table[] = [
  ENROLMENTS,
  COURSE_UNLOCKS,
  SEATS,
  SEAT_HOLDERS,
  WAITING_LIST,
  SAVED_COURSES,
  PROGRESS,
  NOTES,
  APPROVALS,
  YEAR_MOVES,
  ROOMS,
  ROOM_MEMBERS,
  POSTS,
  REPORTS,
  REPORT_DECISIONS,
  ANNOUNCEMENTS,
  CONVERSATIONS,
  CONVERSATION_MESSAGES,
  REVIEWS_SEEN,
];
