/**
 * Money and mail (plan 92 §7): what was bought, by whom and for whom, how it
 * was paid, withdrawn or refunded, how open-teaching and affiliate money is
 * shared, and the school's outbox.
 *
 * Rules this group carries:
 *   - D3: the school is always the seller ("Sold by <school>").
 *   - D4: a payment outside Adminium is normal: the office records it.
 *   - D12, D29, LA16: each sale records the offer kind, the tax class, the
 *     buyer's country with two proofs and a B2B VAT number.
 *   - D13: two start-now texts (digital content, service), a must-be-true
 *     box never ticked in advance, repeated in the confirmation mail.
 *   - D39: buyer and learner apart; a minor's purchase waits for the guardian.
 *   - D55: a withdrawal has a computed state, the 14-day refund deadline and,
 *     for live offers, the share kept, stored at sale.
 *   - D57: a course's refund rule is frozen at sale, never below the law.
 *   - D40: a refund or withdrawal ends access, recalls credits and reverses
 *     shares; a lost dispute ends access, an open one only flags.
 *   - D48/Q23: the ledger is the Earnings add-on's: append-only dated lines,
 *     and the share rules too (its `rules`). The app keeps the referrals and
 *     posts each payment and money event to it.
 *   - D49: attribution only by a click on the school's own host, kept on the
 *     server; no commission on one's own address or card.
 */
import { at, bool, choice, clientKey, createdAt, date, decimal, fk, id, int, money, opt, stampNow, stampWho, table, text, KEPT_FOR_CONTRACT, KEPT_FOR_TAX, type Column, type Table } from "../columns.ts";
import { withdrawalsTable } from "@adminiumjs/legal-kit/manifest";

import { EARNINGS } from "../add-ons.ts";
import { l } from "../labels.ts";
import { MAIL_KINDS, MAIL_LINKS } from "../mail.ts";

function longText(ref: string, label: string): Column {
  return { ref, type: "text", label: l(label), nullable: true };
}

export const PURCHASES: Table = table(
  "purchases",
  "Purchase",
  "Purchases",
  [
    id,
    createdAt,
    clientKey,
    text("ref", 12, "Reference", { rules: { code: { prefix: "PU-", length: 6 } } }),
    // Buyer and learner apart (D39): a guardian or a company buys for someone else. Bought on the school's own pages,
    // the buyer is the learner and the learner is left empty; a guardian's yes makes a purchase for the student.
    // Nobody under age buys for themselves, on any door: a guardian's yes makes the guardian's purchase.
    fk("buyer_id", "people", "Bought by", false, { rules: { linkable: { where: [{ column: "minor", eq: false }] } } }),
    fk("learner_id", "people", "For", true),
    int("for_other", "For someone else", { rules: { formula: { if: [{ isNull: "learner_id" }, 0, 1] } } }),
    // Whom a paid course opens for: the buyer, unless the purchase is for someone else (a guardian's for their student,
    // written by the approval's rule). Adminium's, never the page's.
    { ...fk("opens_for", "people", "Opens for", true), rules: { copy: { via: "buyer_id", from: "id" } } },
    // An offer on sale (a page names no other).
    fk("offer_id", "offers", "Offer", false, { rules: { linkable: { where: [{ column: "state", eq: "on_sale" }] } } }),
    // Bought on the school's pages, an offer is sold only on its own days, whatever the page showed. What the office
    // writes down of a sale made elsewhere is held to none.
    choice("sold_on", "Sold on", { page: "The school's pages", office: "The office" }, { ...opt, rules: { stamp: { set: { byOrigin: { public: "page", staff: "office" } }, on: "create", strict: true } } }),
    at("sold_at", "Moment of sale", {
      ...opt,
      rules: {
        stamp: { set: "now", on: "create", strict: true },
        notBefore: { column: "on_sale_from", via: "offer_id", when: [{ column: "sold_on", eq: "page" }] },
        notAfter: { column: "on_sale_until", via: "offer_id", when: [{ column: "sold_on", eq: "page" }] },
      },
    }),
    // Whoever buys on the school's pages has said they are old enough; the office answers for what it writes down.
    bool("buyer_aged", "Buyer said they are at least the minimum age", false, { rules: { copy: { via: "buyer_id", from: "age_confirmed" } } }),
    int("may_sell", "May be sold", { rules: { formula: { if: [{ and: [{ eq: ["sold_on", "page"] }, { neq: ["buyer_aged", true] }] }, 0, 1] } } }),
    // Frozen at sale (D12, D57), copied from the offer when the purchase is made, whatever the offer says later: its
    // kind, its refund rule and its price; the VAT in it at the school's rate then.
    choice("kind", "Kind", { recorded: "Recorded", live_online: "Live online", in_person: "In person", mixed: "Mixed" }, { rules: { copy: { via: "offer_id", from: "kind" } } }),
    longText("refund_rule", "Refund rule at sale"),
    choice("refund_terms", "Refund rule", { law: "14 days, never below the law", d30: "30 days" }, { ...opt, rules: { copy: { via: "offer_id", from: "refund_rule" } } }),
    money("price", "Price", { rules: { copy: { via: "offer_id", from: "price" } } }),
    decimal("vat_rate", "VAT rate (%)", 2, { ...opt, rules: { personal: false, default: { from: { table: "settings", column: "vat_rate" } } } }),
    money("vat", "VAT", { rules: { personal: false, formula: { round: { div: [{ mul: ["price", { coalesce: ["vat_rate", 0] }] }, { add: [100, { coalesce: ["vat_rate", 0] }] }] } } } }),
    money("net", "Net", { rules: { formula: { sub: ["price", { coalesce: ["vat", 0] }] } } }),
    text("tax_class", 20, "Tax class", opt),
    text("currency", 3, "Currency", { ...opt, rules: { default: { from: { table: "settings", column: "currency" } } } }),
    int("parts", "Parts", { default: 1 }),
    int("parts_paid", "Parts paid", { default: 0 }),
    // Sale evidence (LA16, D29): the buyer's country and its two proofs; a company's VAT number (D60).
    text("buyer_country", 2, "Buyer's country", opt),
    text("country_proofs", 200, "Country proofs", opt),
    text("vat_number", 20, "Buyer's VAT number", opt),
    // The start-now box the buyer ticked (D13): which text, and when.
    choice("start_now", "Start-now agreed", { digital: "Digital content", service: "Service, with a share back" }, opt),
    at("start_now_at", "Start-now agreed at", { ...opt, rules: { stamp: { set: "now", on: { column: "start_now", filled: true } } } }),
    // A withdrawal (D55, LA26), worked out here and copied onto it by Adminium's withdraw door: a digital course started
    // at once with the box, and a company's seats (D60), have no right; a service started at once keeps the sessions
    // had of the sessions sold (frozen at sale); everything else is given back in full.
    bool("company", "A company's purchase", false, { rules: { copy: { via: "offer_id", from: "seats" } } }),
    int("no_right", "No right of withdrawal", {
      default: 0,
      rules: { formula: { if: [{ or: [{ eq: ["start_now", "digital"] }, { eq: ["company", true] }] }, 1, 0] } },
    }),
    int("sessions_of", "Live sessions sold", { ...opt, rules: { copy: { via: "offer_id", from: "sessions" } } }),
    int("sessions_had", "Sessions had", { default: 0, rules: { rollup: { from: "enrolments", via: "purchase_id", sum: "sessions_had" } } }),
    money("kept", "Kept on withdrawal", {
      default: 0,
      rules: {
        // Never empty: a purchase with nothing started at once keeps nothing.
        formula: {
          coalesce: [
            {
              if: [
                { and: [{ eq: ["start_now", "service"] }, { gt: [{ coalesce: ["sessions_of", 0] }, 0] }] },
                { min: ["price", { div: [{ mul: ["price", { min: [{ coalesce: ["sessions_had", 0] }, { coalesce: ["sessions_of", 0] }] }] }, { max: [1, { coalesce: ["sessions_of", 1] }] }] }] },
                0,
              ],
            },
            0,
          ],
        },
      },
    }),
    money("refund", "Given back on withdrawal", { default: 0, rules: { formula: { sub: ["price", { coalesce: ["kept", 0] }] } } }),
    // The legal texts the purchase was placed under: the version the page showed, kept and stamped by Adminium.
    text("legal_version", 40, "Legal texts", { ...opt, rules: { legalVersion: { acceptedAt: "legal_accepted_at" } } }),
    at("legal_accepted_at", "Legal texts accepted", opt),
    // The click it came through (D49): the buyer's own click, kept on the server once they allowed the link's cookie
    // on `/r/<code>`; never a click through their own link (no commission on one's own purchase). Its affiliate is the
    // purchase's, unless the school names one.
    fk("referral_id", "referrals", "Came through link", true, { rules: { linkable: { where: [{ column: "own", eq: 0 }] } } }),
    { ...fk("affiliate_id", "affiliates", "Came through affiliate", true), rules: { copy: { via: "referral_id", from: "affiliate_id" } } },
    fk("approval_id", "approvals", "Guardian approval", true),
    // What the Earnings ledger is handed of the sale (D48): the course sold, its name, the referrer's code.
    fk("course_id", "courses", "Course sold", true, { rules: { copy: { via: "offer_id", from: "course_id" } } }),
    // The enrolment its learner has on that course already, or is given by it: bought again, the same one opens again.
    fk("course_enrolment_id", "enrolments", "Enrolment it opens", true, { rules: { linkBy: { table: "enrolments", on: [{ column: "person_id", equals: "opens_for" }, { column: "course_id", equals: "course_id" }] } } }),
    // Paid and not given back. Only a sale made since Adminium keeps its moment: an older one opens what it opened.
    int("opens", "Opens its course", { default: 0, rules: { formula: { if: [{ isNull: "sold_at" }, 0, { if: [{ or: [{ eq: ["state", "paid"] }, { eq: ["state", "part_paid"] }] }, 1, 0] }] } } }),
    // When it was first paid. A dispute that is won is no new payment: `paid_at` moves then, this never.
    int("was_paid", "Was paid", { default: 0, rules: { formula: { if: [{ isNull: "sold_at" }, 0, { if: [{ eq: ["state", "waiting"] }, 0, 1] }] } } }),
    at("first_paid_at", "First paid", { ...opt, rules: stampNow("was_paid", [1]) }),
    text("offer_title", 140, "Offer at sale", { ...opt, rules: { copy: { via: "offer_id", from: "title" } } }),
    text("affiliate_code", 16, "Affiliate's code", { ...opt, rules: { copy: { via: "affiliate_id", from: "code" } } }),
    // What is paid and still due (the payable's due): its payments, voided ones left out.
    money("paid", "Paid so far", { default: 0, rules: { rollup: { from: "payments", via: "purchase_id", sum: "amount", where: { column: "voided", eq: false } } } }),
    // Due now: what is left, or in parts the part (the last one what is left), so each pay link takes one part;
    // Adminium moves the purchase to paid only once nothing is due.
    money("due", "Still to pay", {
      rules: { formula: { max: [0, { min: [{ sub: ["price", { coalesce: ["paid", 0] }] }, { round: [{ div: ["price", { max: [1, { coalesce: ["parts", 1] }] }] }, 2] }] }] } },
    }),
    // The buyer's address, the payable's (its receipt). A minor buys nothing online: a guardian's yes makes the
    // guardian's purchase for them (`approval_id`, `issues.ts`), which the guardian pays (D39).
    text("payer_email", 254, "Payer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "buyer_id", from: "email", mode: "always" } } }),
    bool("buyer_minor", "Bought by a minor", false, { rules: { copy: { via: "buyer_id", from: "minor" } } }),
    int("pay_open", "Payable online", { rules: { formula: { if: [{ eq: ["buyer_minor", true] }, 0, 1] } } }),
    at("paid_at", "Paid", { ...opt, rules: stampNow("state", ["paid"]) }),
    // What a paid purchase opens (an enrolment Adminium makes when it moves to paid, online or recorded by hand): its
    // way and who wrote it.
    choice("opens_way", "Opens as", { paid: "Paid once" }, { default: "paid" }),
    choice("opens_by", "Opened by", { payments: "A payment" }, { default: "payments" }),
    choice("state", "Status", {
      waiting: "Waiting",
      paid: "Paid",
      part_paid: "Paying in parts",
      refunded: "Refunded",
      withdrawn: "Withdrawn",
      disputed: "Disputed",
    }, {
      default: "waiting",
      tones: { waiting: "info", paid: "pos", part_paid: "info", refunded: "neutral", withdrawn: "neutral", disputed: "danger" },
    }),
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
);

export const PAYMENTS: Table = table(
  "payments",
  "Payment",
  "Payments",
  [
    id,
    createdAt,
    clientKey,
    text("ref", 12, "Reference", { rules: { code: { prefix: "PA-", length: 6 } } }),
    // A purchase's payment, or a membership period's (written by Adminium).
    fk("purchase_id", "purchases", "Purchase", true),
    fk("period_id", "membership_periods", "Membership payment", true),
    money("amount", "Amount"),
    text("currency", 3, "Currency", opt),
    int("part", "Part", opt),
    choice("method", "Paid by", { online: "Online", pay_link: "Pay link", bank: "Bank transfer", cash: "Cash", other: "Other" }),
    at("paid_at", "Paid"),
    // The provider's fee (LM2), for the ledger's lines: written by Adminium from the service's word (LA16).
    money("fee", "Provider fee", opt),
    // The country the payment service knows the payer by (a card's issuing country): sale evidence for EU VAT (LA16).
    text("country", 2, "Payer's country (from the payment service)", opt),
    money("refunded", "Refunded", opt),
    text("payment_ref", 120, "Provider reference", { ...opt, unique: true }),
    text("provider", 40, "Provider", opt),
    // Recorded by the office (D4).
    text("recorded_by", 120, "Recorded by", { ...opt, rules: stampWho }),
    bool("voided", "Voided", false),
    // What the payment hands the Earnings ledger (D48), copied from its purchase: the course (or, for a bundle, the
    // offer), its name, the referrer's code, and the VAT in this payment by the rate frozen at sale.
    fk("course_id", "courses", "Course sold", true, { rules: { copy: { via: "purchase_id", from: "course_id" } } }),
    fk("offer_id", "offers", "Offer sold", true, { rules: { copy: { via: "purchase_id", from: "offer_id" } } }),
    text("label", 140, "Sold", { ...opt, rules: { copy: { via: "purchase_id", from: "offer_title" } } }),
    text("referral_code", 16, "Affiliate's code", { ...opt, rules: { copy: { via: "purchase_id", from: "affiliate_code" } } }),
    // The rate frozen at the sale: the purchase's; a membership's month takes the school's rate when it is paid.
    decimal("vat_rate", "VAT rate (%)", 2, { ...opt, rules: { copy: { via: "purchase_id", from: "vat_rate" }, default: { from: { table: "settings", column: "vat_rate" } } } }),
    // A membership's month (Q22): its plan and the plan's name, for the plan's sale in Earnings.
    fk("plan_id", "membership_plans", "Plan sold", true, { rules: { copy: { via: "period_id", from: "plan_id" } } }),
    text("plan_label", 80, "Plan", { ...opt, rules: { copy: { via: "period_id", from: "plan_name" } } }),
    money("vat", "VAT in it", {
      ...opt,
      rules: { formula: { div: [{ mul: ["amount", { coalesce: ["vat_rate", 0] }] }, { add: [100, { coalesce: ["vat_rate", 0] }] }] } },
    }),
    // A member's month (Q22 A, LA56): the period's kind, its member and first day, copied from the period. A month's
    // payment is shared at finance's close by the member's completed lessons (`member_months`).
    choice("period_kind", "Membership payment kind", { period: "Period", difference: "Upgrade difference", fee: "Joining fee", trial: "Free trial" }, {
      ...opt,
      rules: { copy: { via: "period_id", from: "kind" } },
    }),
    fk("member_id", "people", "Member", true, { rules: { copy: { via: "period_id", from: "person_id" } } }),
    date("period_from", "Period from", { ...opt, rules: { copy: { via: "period_id", from: "starts_on" } } }),
  ],
  {
    keyField: "ref",
    keep: KEPT_FOR_TAX,
    // A course's sale, posted once to the Earnings ledger: the school's lines, each payee's share by Earnings' rules,
    // and the referrer's line (D48).
    //
    // A membership's month is shared by the member's completed lessons (Q22 A, LA56): its member month (`member_months`)
    // posts at finance's close (O6), each course's slice a sale of its course, what no course took a sale of the plan.
    // A month's payment made before 0.4.1 was posted whole as a plan sale when paid, and stays so.
    postings: [
      {
        id: "sale",
        into: { addOn: "earnings", ledger: "earnings", action: "sale" },
        needs: EARNINGS,
        post: { on: { create: true } },
        only: { column: "course_id", set: true },
        map: { amount: "amount", vat: "vat", fee: "fee", currency: "currency", on: "paid_at", what: "course_id", label: "label", code: "referral_code" },
      },
      {
        // A bundle's (an offer of no one course): a sale of the offer, so a month's lines still equal its payments.
        id: "bundle-sale",
        into: { addOn: "earnings", ledger: "earnings", action: "sale" },
        needs: EARNINGS,
        post: { on: { create: true } },
        only: { column: "offer_id", set: true },
        unlessSet: "course_id",
        map: { amount: "amount", vat: "vat", fee: "fee", currency: "currency", on: "paid_at", what: "offer_id", label: "label", code: "referral_code" },
      },
      {
        // An upgrade's difference or a joining fee: a sale of the plan when paid. A month's own payment is shared.
        id: "membership-sale",
        into: { addOn: "earnings", ledger: "earnings", action: "sale" },
        needs: EARNINGS,
        post: { on: { create: true } },
        only: { column: "period_kind", in: ["difference", "fee"] },
        map: { amount: "amount", vat: "vat", fee: "fee", currency: "currency", on: "paid_at", what: "plan_id", label: "plan_label" },
      },
    ],
  },
);

/**
 * A refund done or undone, a dispute opened, won or lost on a payment (LA21), dated when the money moved. Adminium
 * alone writes these rows, once each (`ref`); nobody changes or deletes one. Earnings (T12) posts from them, and the
 * reports count refunds by `at`.
 */
export const MONEY_EVENTS: Table = table(
  "money_events",
  "Money event",
  "Money events",
  [
    id,
    createdAt,
    fk("payment_id", "payments", "Payment"),
    text("ref", 120, "Reference", { unique: true }),
    choice("kind", "Event", { refund: "Refund", refund_undone: "Refund undone", dispute_opened: "Dispute opened", dispute_won: "Dispute won", dispute_lost: "Dispute lost" }, {
      tones: { refund: "neutral", refund_undone: "info", dispute_opened: "danger", dispute_won: "pos", dispute_lost: "danger" },
    }),
    money("amount", "Amount"),
    at("at", "When the money moved"),
    text("currency", 3, "Currency", opt),
    choice("source", "By", { staff: "Staff", member: "The member", app: "The app", auto: "Automatic", provider: "The payment service", dispute: "A dispute" }, opt),
    // The member month of the payment (LA56): a refund of a member's month gives back what its close posted.
    fk("member_month_id", "member_months", "Member month", true, { rules: { linkBy: { table: "member_months", on: [{ column: "payment_id", equals: "payment_id" }] } } }),
  ],
  {
    keep: KEPT_FOR_TAX,
    // Earnings gives back in proportion on every line the payment made (a refund, a lost dispute), restores on a refund
    // undone, and flags an open or won dispute.
    postings: [
      {
        id: "event",
        into: { addOn: "earnings", ledger: "earnings", action: "event" },
        needs: EARNINGS,
        post: { on: { create: true } },
        map: { kind: "kind", amount: "amount", at: "at", payment: "payment_id" },
      },
      {
        // A member's month posted at its close (LA56): its lines are its member month's, given back the same way.
        id: "member-event",
        into: { addOn: "earnings", ledger: "earnings", action: "event" },
        needs: EARNINGS,
        post: { on: { create: true } },
        only: { column: "member_month_id", set: true },
        map: { kind: "kind", amount: "amount", at: "at", payment: "member_month_id" },
      },
    ],
  },
);

/** A withdrawal (D55): its deadline, what is kept for a live offer, what goes back. */
export const WITHDRAWALS: Table = table(
  "withdrawals",
  "Withdrawal",
  "Withdrawals",
  [
    id,
    createdAt,
    fk("purchase_id", "purchases", "Purchase", false, { unique: true }),
    // The buyer, the moment and the refund's deadline: Adminium's, whoever writes the row (the buyer's own withdraw
    // door, LA26, or the office for one sent by post).
    { ...fk("person_id", "people", "Withdrawn by"), rules: { copy: { via: "purchase_id", from: "buyer_id" } } },
    at("received_at", "Received", { rules: { stamp: { set: "now", on: "create" } } }),
    // Refunded by this day: 14 days after the withdrawal was received.
    at("refund_by", "Refund by", { rules: { stamp: { set: { addMinutes: { hours: 336 } }, on: "create" } } }),
    // What was started at once: nothing (a digital course not started, in full), or a service, with its share kept.
    choice("kind", "Started at once", { digital: "Digital content (no right)", service: "Service, with a share kept" }, { ...opt, rules: { copy: { via: "purchase_id", from: "start_now" } } }),
    int("sessions_had", "Sessions had", { ...opt, rules: { copy: { via: "purchase_id", from: "sessions_had" } } }),
    int("sessions_of", "Sessions in all", { ...opt, rules: { copy: { via: "purchase_id", from: "sessions_of" } } }),
    // What is kept and given back: the purchase's, as the withdraw door copies them.
    money("kept", "Kept", { default: 0 }),
    money("refund", "To refund"),
    // The buyer's declaration (§ 356a BGB): the name and address it was sent under, and its language.
    text("name", 200, "Name", { ...opt, semantic: "name" }),
    text("email", 254, "E-mail", { ...opt, semantic: "email" }),
    text("language", 16, "Language", opt),
    at("refunded_at", "Refunded", opt),
    choice("state", "Status", { received: "Received", refunded: "Refunded", refused: "No right of withdrawal" }, {
      default: "received",
      tones: { received: "warn", refunded: "pos", refused: "neutral" },
    }),
  ],
  { keep: KEPT_FOR_CONTRACT },
);

/**
 * A withdrawal sent by the form anybody can open, without signing in (§ 356a BGB): what the person typed, as it was
 * typed. Adminium's own shape for it (the legal kit), so the number, the moment and the retry key are its rules. Nothing
 * here says whether the name or the address is known: staff read the notice, find the purchase and link it.
 */
export const WITHDRAWAL_NOTICES: Table = {
  ...(withdrawalsTable({
    ref: "withdrawal_notices",
    orders: "purchases",
    labels: { orderRef: l("Course or membership, as typed"), all: l("The whole contract"), order: l("Purchase") },
  }) as unknown as Table),
  label: l("Withdrawal sent by form"),
  labelPlural: l("Withdrawals sent by form"),
};

/** An affiliate's click and what came of it (D49). */
export const REFERRALS: Table = table(
  "referrals",
  "Referral",
  "Referrals",
  [
    id,
    createdAt,
    fk("affiliate_id", "affiliates", "Affiliate"),
    fk("person_id", "people", "Person", true),
    // Whose click it is (the visitor signed in, or the buyer at checkout), and whether it is through their own link.
    // What came of it is the purchase that names it (`purchases.referral_id`).
    fk("affiliate_person_id", "people", "Affiliate's person", true, { rules: { copy: { via: "affiliate_id", from: "person_id", mode: "always" } } }),
    // The same person on both sides: the clicker and the link's own person (LA65, `same` compares two links).
    int("own", "Through their own link", {
      default: 0,
      rules: { formula: { if: [{ same: ["affiliate_person_id", "person_id"] }, 1, 0] } },
    }),
    choice("state", "Status", { clicked: "Clicked", bought: "Bought", refused: "No commission" }, { default: "clicked", tones: { clicked: "info", bought: "pos", refused: "neutral" } }),
    text("refused_why", 140, "Why no commission", opt),
    // Payable after the hold (D49).
    at("payable_at", "Payable from", opt),
  ],
);

/** The school's e-mails (P6), each a row the office can read, send early or send again (`mail.ts`). */
export const OUTBOX: Table = table(
  "outbox",
  "Message",
  "Messages",
  [
    id,
    choice("kind", "Kind", MAIL_KINDS),
    fk("person_id", "people", "To", true),
    ...Object.values(MAIL_LINKS).map(([column, references, label]) => fk(column, references, label, true)),
    text("to_address", 254, "Sent to", opt),
    text("language", 16, "Language", opt),
    choice("status", "Status", { queued: "Waiting to go", held: "Held", sent: "Sent", failed: "Couldn't send", skipped: "Not sent" }, {
      default: "queued",
      tones: { queued: "info", held: "warn", sent: "pos", failed: "danger", skipped: "neutral" },
    }),
    text("error", 300, "Why", opt),
    // A held message (an invoice's reminders): why it was skipped, finance's own words in its place, who approved it.
    text("skip_reason", 40, "Why not sent", opt),
    text("subject_override", 300, "Subject sent", opt),
    longText("body_override", "Words sent"),
    text("approved_by", 120, "Approved by", opt),
    at("due_at", "Due at", opt),
    at("sent_at", "Sent at", opt),
    // Adminium's digest of a producer's `repeat` value: one message per change heard of.
    text("repeat_key", 64, "Repeat key", opt),
    text("created_by", 120, "Queued by", { ...opt, rules: stampWho }),
    clientKey,
    createdAt,
  ],
);

export const MONEY_TABLES: Table[] = [PURCHASES, PAYMENTS, MONEY_EVENTS, WITHDRAWALS, WITHDRAWAL_NOTICES, REFERRALS, OUTBOX];
