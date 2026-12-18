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
 *   - D48/Q23: the ledger is the Earnings add-on's: append-only dated lines.
 *     The app keeps the share rules and the referrals; Earnings keeps lines.
 *   - D49: attribution only by a click on the school's own host, kept on the
 *     server; no commission on one's own address or card.
 */
import { at, bool, choice, clientKey, createdAt, decimal, fk, id, int, money, opt, stampNow, stampWho, table, text, KEPT_FOR_CONTRACT, KEPT_FOR_TAX, type Column, type Table } from "../columns.ts";
import { l } from "../labels.ts";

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
    // Buyer and learner apart (D39): a guardian or a company buys for someone else.
    fk("buyer_id", "people", "Bought by"),
    fk("learner_id", "people", "For", true),
    fk("offer_id", "offers", "Offer"),
    // Frozen at sale (D12, D57): the kind, the refund rule and the prices, whatever the offer says later.
    choice("kind", "Kind", { recorded: "Recorded", live_online: "Live online", in_person: "In person", mixed: "Mixed" }),
    longText("refund_rule", "Refund rule at sale"),
    money("price", "Price"),
    money("net", "Net"),
    money("vat", "VAT"),
    decimal("vat_rate", "VAT rate (%)", 2),
    text("tax_class", 20, "Tax class", opt),
    text("currency", 3, "Currency"),
    int("parts", "Parts", { default: 1 }),
    int("parts_paid", "Parts paid", { default: 0 }),
    // Sale evidence (LA16, D29): the buyer's country and its two proofs; a company's VAT number (D60).
    text("buyer_country", 2, "Buyer's country", opt),
    text("country_proofs", 200, "Country proofs", opt),
    text("vat_number", 20, "Buyer's VAT number", opt),
    // The start-now box the buyer ticked (D13): which text, and when.
    choice("start_now", "Start-now agreed", { digital: "Digital content", service: "Service, with a share back" }, opt),
    at("start_now_at", "Start-now agreed at", opt),
    // The legal texts the purchase was placed under (Adminium keeps the version; slice 6 adds the rule).
    text("legal_version", 40, "Legal texts", opt),
    fk("affiliate_id", "affiliates", "Came through affiliate", true),
    fk("approval_id", "approvals", "Guardian approval", true),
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
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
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
  ],
  { keep: KEPT_FOR_TAX },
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
    fk("person_id", "people", "Withdrawn by"),
    at("received_at", "Received"),
    // Refunded by this day: 14 days after the withdrawal was received.
    at("refund_by", "Refund by"),
    choice("kind", "Kind", {
      not_started: "Digital, not started",
      digital_started: "Digital, started with the start-now box (no right)",
      service: "Service, with a share kept",
      b2b: "Company purchase (no right)",
    }),
    int("sessions_had", "Sessions had", opt),
    int("sessions_of", "Sessions in all", opt),
    money("kept", "Kept"),
    money("refund", "To refund"),
    at("refunded_at", "Refunded", opt),
    choice("state", "Status", { received: "Received", refunded: "Refunded", refused: "No right of withdrawal" }, {
      default: "received",
      tones: { received: "warn", refunded: "pos", refused: "neutral" },
    }),
  ],
  { keep: KEPT_FOR_CONTRACT },
);

/** How a course's money is shared with its instructor (Q22 A: membership money per member). */
export const SHARE_RULES: Table = table(
  "share_rules",
  "Share rule",
  "Share rules",
  [
    id,
    createdAt,
    fk("course_id", "courses", "Course"),
    fk("staff_id", "staff", "Paid to"),
    decimal("percent", "Share (%)", 2),
    choice("basis", "Share of", { net: "Net of VAT and the provider's fee" }, { default: "net" }),
    at("from_at", "From"),
    at("until_at", "Until", opt),
  ],
);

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
    fk("purchase_id", "purchases", "Purchase", true),
    choice("state", "Status", { clicked: "Clicked", bought: "Bought", refused: "No commission" }, { default: "clicked", tones: { clicked: "info", bought: "pos", refused: "neutral" } }),
    text("refused_why", 140, "Why no commission", opt),
    // Payable after the hold (D49).
    at("payable_at", "Payable from", opt),
  ],
);

/** The school's e-mails (P6), each a row the office can read, send early or send again. */
export const OUTBOX: Table = table(
  "outbox",
  "Message",
  "Messages",
  [
    id,
    choice("kind", "Kind", {
      enrolled: "Enrolled",
      receipt: "Receipt",
      withdrawal_received: "Withdrawal received",
      withdrawal_outcome: "Withdrawal outcome",
      course_changes: "A course changes",
      lessons_opened: "Lessons opened",
      class_tomorrow: "Class tomorrow",
      class_changed: "Class changed",
      recording_up: "Recording is up",
      assignment_due: "Work due",
      graded: "Graded",
      peer_feedback: "Peer feedback",
      answered: "Question answered",
      announcement: "Announcement",
      certificate: "Certificate earned",
      report_card: "Report card published",
      absence: "Absence recorded",
      guardian_invite: "Guardian invitation",
      guardian_summary: "Guardian weekly summary",
      approval_asked: "Approval asked",
      seat_invite: "Seat invitation",
      waiting_place: "Waiting-list place",
      application: "Application",
      staff_digest: "Staff digest",
    }),
    fk("person_id", "people", "To", true),
    fk("course_id", "courses", "Course", true),
    fk("purchase_id", "purchases", "Purchase", true),
    text("to_address", 254, "Sent to", opt),
    text("language", 16, "Language", opt),
    choice("status", "Status", { queued: "Waiting to go", sent: "Sent", failed: "Couldn't send", skipped: "Not sent" }, {
      default: "queued",
      tones: { queued: "info", sent: "pos", failed: "danger", skipped: "neutral" },
    }),
    text("error", 300, "Why", opt),
    at("due_at", "Due at", opt),
    at("sent_at", "Sent at", { ...opt, rules: stampNow("status", ["sent"]) }),
    text("created_by", 120, "Queued by", { ...opt, rules: stampWho }),
    clientKey,
    createdAt,
  ],
);

export const MONEY_TABLES: Table[] = [PURCHASES, PAYMENTS, MONEY_EVENTS, WITHDRAWALS, SHARE_RULES, REFERRALS, OUTBOX];
