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
 *   - `content_kind`, the kind of what it sells (D12, M11): recorded content
 *     ends the right of withdrawal at first access with consent, live
 *     teaching shares back what was had. The engine's withdrawal by plan kind
 *     is plan 92's own ask (LA27); until then Adminium's D29 rule holds.
 */
import { at, bool, choice, createdAt, date, fk, id, int, money, opt, table, text, KEPT_FOR_TAX, type Table } from "../columns.ts";
import { l } from "../labels.ts";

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
    // What it sells, for the withdrawal text (D12, M11): recorded, live or both.
    choice("content_kind", "Sells", { recorded: "Recorded courses", live: "Live teaching", mixed: "Recorded and live" }, { default: "recorded" }),
    int("trial_days", "Free trial (days)", { ...opt, rules: { validation: { min: 1, max: 90 } } }),
    // How long before a trial without a card ends the member is told (P6 M6): three days.
    int("trial_notice_hours", "Trial ending notice (hours)", { default: 72, rules: { validation: { min: 1, max: 72 } } }),
    money("joining_fee", "Joining fee", { ...opt, rules: { validation: { min: 0.01 } } }),
    int("max_periods", "Ends after (periods)", { ...opt, rules: { validation: { min: 1, max: 120 } } }),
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

export const MEMBERSHIP_TABLES: Table[] = [MEMBERSHIP_PLANS, PLAN_COURSES, MEMBERSHIPS, MEMBERSHIP_PERIODS];
