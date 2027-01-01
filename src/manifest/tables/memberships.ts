/**
 * Memberships (plan 92 §4.2, O10; Adminium 0.4.0-rc.13 and later): a plan
 * paid every period until it ends, run by Adminium's `memberships` word.
 *
 * Adminium keeps each membership in its own record and mirrors it into the
 * two tables named in `memberships.ts`: one member row per membership and one
 * row per period paid or owed. Every column it names there is written by
 * Adminium alone; no role, page or public entry writes one. A period is paid
 * through the period payable (`memberships.ts`).
 *
 * What a plan opens is the school's own (Q14, Q22):
 *   - `covers` all published courses, a collection (`plan_courses`), or so
 *     many credits a period, each opening one course while the membership is
 *     current (`course_unlocks`, M9: the "current" check is LA1's);
 *   - `content_kind`, the kind of what it sells (D12): for the staff. The
 *     right of withdrawal does not turn on it: every membership keeps it, with
 *     a share kept for the days used. A course paid in parts is the exception,
 *     by its course's kind (`parts_kind`).
 */
import { at, bool, choice, createdAt, date, decimal, fk, id, int, money, opt, stampNow, table, text, KEPT_FOR_TAX, type Table } from "../columns.ts";
import { EARNINGS } from "../add-ons.ts";
import { l } from "../labels.ts";
import { OFFER_KINDS } from "./teaching.ts";

/** The plan periods Adminium bills by. */
export const PLAN_PERIODS = { day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };

/** A membership's status, as Adminium writes it (`memberships.ts` maps each of Adminium's words to one). */
export const MEMBER_STATUSES = {
  pending: "Sign-up open",
  trial: "Trial",
  active: "Current",
  past_due: "Past due",
  lapsed: "Lapsed",
  paused: "Paused",
  ending: "Ending",
  ended: "Ended",
};
export const MEMBER_WAYS = { provider: "Card or PayPal", link: "Pay link", trial: "Free trial, no card" };
export const PERIOD_KINDS = { period: "Period", difference: "Upgrade difference", fee: "Joining fee", trial: "Free trial" };
export const PERIOD_STATES = { due: "Payment due", paid: "Paid", refunded: "Refunded", disputed: "Disputed", void: "Void" };

export const MEMBERSHIP_PLANS: Table = table(
  "membership_plans",
  "Membership plan",
  "Membership plans",
  [
    id,
    createdAt,
    text("name", 80, "Name", { semantic: "name", rules: { personal: false } }),
    text("description", 300, "What it gives", { ...opt, rules: { personal: false } }),
    money("price", "Price", { rules: { validation: { min: 1 } } }),
    choice("period", "Billed", PLAN_PERIODS, { default: "month" }),
    int("period_count", "Every (periods)", { default: 1, rules: { validation: { min: 1, max: 12 } } }),
    // What it opens (Q14): every published course, the plan's collection, or credits.
    choice("covers", "Opens", { all: "Every course", collection: "The plan's courses", credits: "Courses by credit" }, { default: "all" }),
    int("credits", "Credits per period", { ...opt, rules: { validation: { min: 1, max: 50 }, requiredWhen: { column: "covers", in: ["credits"] } } }),
    // What it sells (D12): recorded, live or both.
    choice("content_kind", "Sells", { recorded: "Recorded courses", live: "Live teaching", mixed: "Recorded and live" }, { default: "recorded" }),
    int("trial_days", "Free trial (days)", { ...opt, rules: { validation: { min: 1, max: 90 } } }),
    // How long before a trial without a card ends the member is told (P6 M6): three days.
    int("trial_notice_hours", "Trial ending notice (hours)", { default: 72, rules: { validation: { min: 1, max: 72 } } }),
    money("joining_fee", "Joining fee", { ...opt, rules: { validation: { min: 0.01 } } }),
    int("max_periods", "Ends after (periods)", { ...opt, rules: { validation: { min: 1, max: 120 } } }),
    // Paying in parts (D36): the plan is one course in `max_periods` parts, each part a period; it opens the course
    // (its collection holds it) while the membership is current, so a missed part pauses access. Offered on that
    // course's page as its offer in parts, never on the plans page.
    fk("parts_course_id", "courses", "A course paid in parts", true),
    // That course's kind, empty on every other plan: a recorded course bought in parts is digital content, as one bought
    // at once is (`memberships.ts` reads it for the right of withdrawal).
    choice("parts_kind", "Kind of the course paid in parts", OFFER_KINDS, { ...opt, rules: { copy: { via: "parts_course_id", from: "kind", mode: "always" } } }),
    int("minimum_periods", "Minimum term (periods)", { ...opt, rules: { validation: { min: 1, max: 60 } } }),
    bool("active", "On sale", true),
    int("sort", "Position", { default: 0 }),
  ],
  { keyField: "name" },
);

/** The courses a collection plan opens (Q14). */
export const PLAN_COURSES: Table = table(
  "plan_courses",
  "Course a plan opens",
  "Courses plans open",
  [id, fk("plan_id", "membership_plans", "Membership plan"), fk("course_id", "courses", "Course")],
  { unique: [["plan_id", "course_id"]] },
);

/** One row per membership: Adminium's mirror of its own record, written only by Adminium. */
export const MEMBERSHIPS: Table = table(
  "memberships",
  "Membership",
  "Memberships",
  [
    id,
    fk("person_id", "people", "Member"),
    // Empty once the person is erased.
    text("email", 254, "E-mail", { ...opt, semantic: "email" }),
    fk("plan_id", "membership_plans", "Plan"),
    fk("next_plan_id", "membership_plans", "Next plan", true),
    choice("status", "Status", MEMBER_STATUSES, {
      default: "pending",
      tones: { pending: "info", trial: "info", active: "pos", past_due: "warn", lapsed: "danger", paused: "neutral", ending: "warn", ended: "neutral" },
    }),
    date("paid_through", "Paid up to", opt),
    at("renews_at", "Renews", opt),
    at("trial_ends_at", "Trial ends", opt),
    at("pauses_at", "Pauses from", opt),
    at("price_moves_at", "New price from", opt),
    choice("way", "Pays with", MEMBER_WAYS, { default: "provider" }),
    text("legal_version", 40, "Legal texts version", opt),
    at("terms_accepted_at", "Terms accepted", opt),
    bool("early_start", "Asked to start within the withdrawal period", false),
    text("staff_note", 500, "Note for the school", { ...opt, rules: { personal: true } }),
    { ...createdAt, ref: "joined_at", label: l("Joined") },
    // A course paid in parts (D36): its plan's course and parts, the parts paid, and whether every one is. A refund
    // of a part takes it back off the count.
    fk("parts_course_id", "courses", "Course paid in parts", true, { rules: { copy: { via: "plan_id", from: "parts_course_id", mode: "always" } } }),
    int("parts_of", "Parts", { ...opt, rules: { copy: { via: "plan_id", from: "max_periods", mode: "always" } } }),
    int("parts_paid", "Parts paid", { default: 0, rules: { rollup: { from: "membership_periods", via: "membership_id", count: true, where: { column: "state", eq: "paid" } } } }),
    int("in_parts", "A course paid in parts", { default: 0, rules: { formula: { if: [{ gte: ["parts_of", 1] }, 1, 0] } } }),
    // What its course's unlock and enrolment are written with (`issues.ts`).
    text("parts_way", 20, "Way in", { default: "parts" }),
    text("parts_by", 20, "Written by", { default: "membership" }),
    // Its own for each membership, so a course paid in parts a second time is unlocked a second time.
    text("unlock_code", 7, "Unlock code", { ...opt, rules: { code: { prefix: "P-", length: 5 } } }),
    int("parts_done", "Every part paid", {
      default: 0,
      rules: { formula: { if: [{ and: [{ gte: ["parts_of", 1] }, { gte: ["parts_paid", "parts_of"] }] }, 1, 0] } },
    }),
    // The enrolment the member has on that course already: paid for again in parts, the same one opens again. Only for
    // one agreed since Adminium keeps the moment: an older one opens what it opened.
    at("agreed_at", "Agreed", { ...opt, rules: { stamp: { set: "now", on: "create" } } }),
    fk("course_enrolment_id", "enrolments", "Enrolment it opens", true, { rules: { linkBy: { table: "enrolments", on: [{ column: "person_id", equals: "person_id" }, { column: "course_id", equals: "parts_course_id" }] } } }),
    int("parts_kept", "The course is theirs", {
      default: 0,
      rules: { formula: { if: [{ isNull: "agreed_at" }, 0, { if: [{ and: [{ eq: ["status", "ended"] }, { eq: ["parts_done", 1] }] }, 1, 0] }] } },
    }),
    // Once, by the last part: a part given back and paid again, or a dispute that is won, is no new purchase.
    int("parts_were_kept", "Every part was paid once", { default: 0, rules: { formula: { if: [{ isNull: "parts_kept_at" }, "parts_kept", 1] } } }),
    at("parts_kept_at", "The course theirs since", { ...opt, rules: stampNow("parts_were_kept", [1]) }),
  ],
  { keyField: "email" },
);

/** One row per period paid or owed, written only by Adminium; paid through the period payable. */
export const MEMBERSHIP_PERIODS: Table = table(
  "membership_periods",
  "Membership payment",
  "Membership payments",
  [
    id,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "MP-", length: 6 } } }),
    fk("membership_id", "memberships", "Membership"),
    // The member, copied from the membership: whose completed lessons share the month's payment (LA56).
    fk("person_id", "people", "Member", true, { rules: { copy: { via: "membership_id", from: "person_id" } } }),
    fk("plan_id", "membership_plans", "Plan", true),
    // The plan's name when the period was written: what its payment's sale is called in Earnings.
    text("plan_name", 80, "Plan's name", { ...opt, rules: { copy: { via: "plan_id", from: "name" } } }),
    choice("kind", "Kind", PERIOD_KINDS, { default: "period" }),
    date("starts_on", "From"),
    date("ends_on", "To"),
    money("amount", "Amount", { default: 0 }),
    money("due", "Still to pay", { default: 0 }),
    choice("state", "Payment state", PERIOD_STATES, {
      default: "due",
      tones: { due: "warn", paid: "pos", refunded: "neutral", disputed: "danger", void: "neutral" },
    }),
    // Who pays: the member's e-mail when the period was written (the pay link's address).
    text("holder_email", 254, "Holder's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "membership_id", from: "email", mode: "always" } } }),
    createdAt,
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
);

/**
 * A member's month (Q22 A, LA56): one per payment of a membership's period, made by Adminium when the payment is
 * written (`issues.ts`), with what was paid. Nothing is posted while it is open; finance's close (O6) shares it among
 * the courses the member completed lessons in that month (`course_months`, each a sale of its course) and leaves what
 * no course took to the plan (`rest`, a sale of the plan). Closed once: its lines are Earnings', and a refund of the
 * payment gives them back (`money_events.member_month_id`). The payment itself is Adminium's and never changed.
 */
export const MEMBER_MONTHS: Table = table(
  "member_months",
  "Member month",
  "Member months",
  [
    id,
    fk("payment_id", "payments", "Membership payment", false, { unique: true }),
    fk("person_id", "people", "Member"),
    date("month", "Month"),
    money("amount", "Amount"),
    // The rate frozen on the payment, and the VAT in what was paid by it (amounts, not a VAT number: not personal).
    decimal("vat_rate", "VAT rate (%)", 2, { ...opt, rules: { personal: false } }),
    money("vat", "VAT in it", { ...opt, rules: { personal: false, formula: { div: [{ mul: ["amount", { coalesce: ["vat_rate", 0] }] }, { add: [100, { coalesce: ["vat_rate", 0] }] }] } } }),
    money("fee", "Provider fee", opt),
    text("currency", 3, "Currency", opt),
    at("paid_at", "Paid"),
    fk("plan_id", "membership_plans", "Plan", true),
    text("plan_label", 80, "Plan", opt),
    // Finance's close of the month (O6), once.
    bool("closed", "Month closed", false),
    at("closed_at", "Month closed at", { ...opt, rules: stampNow("closed", [true]) }),
    // What no course took (a month with no lesson completed): a sale of the plan. Written at the close.
    money("rest", "Left to the plan", opt),
    money("rest_vat", "VAT in what is left", { ...opt, rules: { personal: false } }),
  ],
  {
    postings: [
      {
        id: "member-rest",
        into: { addOn: "earnings", ledger: "earnings", action: "sale" },
        needs: EARNINGS,
        post: { on: { column: "closed_at", set: true } },
        only: { column: "rest", set: true },
        map: { amount: "rest", vat: "rest_vat", fee: "fee", currency: "currency", on: "paid_at", what: "plan_id", label: "plan_label" },
      },
    ],
  },
);

/**
 * A member's course in a month (Q22 A, LA56): made by Adminium when the member completes their first lesson of the
 * course that month (`issues.ts`, one per member, course and month, the month by the completion's moment on the
 * school's calendar), and counting every lesson completed in it. Finance's month-end close (O6) names the member's
 * month and writes the course's slice of its payment, by lessons; the slices post to Earnings as lines of that member
 * month, so a refund of the payment gives them back. Nobody else writes one.
 */
export const COURSE_MONTHS: Table = table(
  "course_months",
  "Member's course month",
  "Members' course months",
  [
    id,
    fk("person_id", "people", "Member"),
    fk("course_id", "courses", "Course"),
    date("month", "Month"),
    // The completion that made it (Adminium's).
    fk("first_progress_id", "progress", "First lesson completed", true),
    text("course_title", 160, "Course's title", { ...opt, rules: { copy: { via: "course_id", from: "title" } } }),
    // The lessons completed in the month, counted by Adminium (each one's own row, `lesson_months`).
    int("lessons", "Lessons completed", { default: 0, rules: { rollup: { from: "lesson_months", via: "course_month_id", count: true } } }),
    // Written at the month's close (O6): the member month it shares, the slice and the VAT in it.
    fk("member_month_id", "member_months", "Member month", true),
    money("slice", "Share of the payment", opt),
    money("slice_vat", "VAT in the share", { ...opt, rules: { personal: false } }),
  ],
  {
    unique: [["person_id", "course_id", "month"]],
    // The slice, at the close: a sale of the course, a line of its member month (so a refund of the payment finds it).
    postings: [
      {
        id: "member-share",
        into: { addOn: "earnings", ledger: "earnings", action: "sale" },
        needs: EARNINGS,
        via: "member_month_id",
        post: { on: { column: "closed_at", set: true } },
        only: { column: "slice", set: true },
        map: { amount: "slice", vat: "slice_vat", currency: { parent: "currency" }, on: { parent: "paid_at" }, what: "course_id", label: "course_title" },
      },
    ],
  },
);

/** A lesson a member completed, in its month (LA56): made by Adminium with the completion, counted by its course month. */
export const LESSON_MONTHS: Table = table(
  "lesson_months",
  "Lesson completed in a month",
  "Lessons completed by month",
  [
    id,
    fk("progress_id", "progress", "Lesson progress", false, { unique: true }),
    fk("person_id", "people", "Member"),
    fk("course_id", "courses", "Course"),
    date("month", "Month"),
    // Matched by Adminium by member, course and month; never named by anyone.
    fk("course_month_id", "course_months", "Course month", true, {
      rules: { linkBy: { table: "course_months", on: [{ column: "person_id", equals: "person_id" }, { column: "course_id", equals: "course_id" }, { column: "month", equals: "month" }] } },
    }),
  ],
);

export const MEMBERSHIP_TABLES: Table[] = [MEMBERSHIP_PLANS, PLAN_COURSES, MEMBERSHIPS, MEMBERSHIP_PERIODS, MEMBER_MONTHS, COURSE_MONTHS, LESSON_MONTHS];
