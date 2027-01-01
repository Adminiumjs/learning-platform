/**
 * Selling memberships (Adminium 0.4.0-rc.13 and later): the `memberships`
 * word, mapped onto `tables/memberships.ts`, and the payable a period is paid
 * through. It arrives switched off: whoever manages payments in Adminium
 * switches it on once a payment service is live and they have chosen what a
 * failed renewal does. Nothing here chooses that.
 */
import { setting } from "./columns.ts";
import { MEMBER_STATUSES } from "./tables/memberships.ts";

/** Where a member comes back to on the school's pages, after paying or managing a card (S20). */
export const MEMBERSHIP_RETURN = "/account/membership";
/** Where a buyer comes back to after paying for a course (S5s, S19 their purchases). */
export const PURCHASE_RETURN = "/account/money";

/** Adminium's word for each status, and the member row's value for it. */
const STATUS_VALUES = { pending: "pending", trialing: "trial", active: "active", pastDue: "past_due", lapsed: "lapsed", paused: "paused", cancelling: "ending", ended: "ended" } as const;
for (const value of Object.values(STATUS_VALUES)) if (!(value in MEMBER_STATUSES)) throw new Error(`memberships.status has no "${value}"`);

/** A plan is priced in the school's own currency (settings). */
const CURRENCY = { setting: setting("currency") };

export const MEMBERSHIPS = [
  {
    members: "memberships",
    // Nobody under age agrees to pay by themselves: asked on joining, coming back and every dearer price, never on
    // leaving, nor on a period of a membership that was paid for before.
    startRequires: { table: "first_visits", by: "person_id", where: [{ column: "minor", in: [false] }, { column: "age_confirmed", in: [true] }] },
    plans: {
      table: "membership_plans",
      name: "name",
      amount: "price",
      currency: CURRENCY,
      period: "period",
      periodCount: "period_count",
      trialDays: "trial_days",
      active: "active",
      // One learner per membership: no family plans (seats are LA6).
      quantity: null,
      joiningFee: "joining_fee",
      maxPeriods: "max_periods",
      minimumPeriods: "minimum_periods",
      // A membership keeps the right to withdraw for its 14 days, whatever its plan opens: a member who asked to start
      // at once pays for the days used. Only a recorded course paid in parts is a purchase of that course, as one
      // paid at once is: its right ends at first access, with the buyer's consent.
      content: { column: "parts_kind", recorded: ["recorded"] },
    },
    member: {
      customer: "person_id",
      email: "email",
      plan: "plan_id",
      nextPlan: "next_plan_id",
      status: { column: "status", values: STATUS_VALUES },
      paidThrough: "paid_through",
      renewsAt: "renews_at",
      trialEndsAt: "trial_ends_at",
      pausesAt: "pauses_at",
      priceMovesAt: "price_moves_at",
      way: "way",
      legal: { version: "legal_version", acceptedAt: "terms_accepted_at", earlyStart: "early_start" },
    },
    periods: {
      table: "membership_periods",
      membership: "membership_id",
      plan: "plan_id",
      kind: "kind",
      trials: true,
      start: "starts_on",
      end: "ends_on",
      amount: "amount",
      due: "due",
      state: { column: "state", due: "due", paid: "paid", refunded: "refunded", disputed: "disputed", void: "void" },
    },
    returnTo: MEMBERSHIP_RETURN,
  },
];

/**
 * What Adminium takes online. Only a membership's period for now: a course's
 * checkout waits on the sale evidence (LA16), and the office records money
 * paid outside Adminium by hand (D4).
 */
export const PAYMENTS = {
  payables: [
    {
      table: "membership_periods",
      label: "ref",
      amount: { column: "amount" },
      currency: CURRENCY,
      due: { column: "due" },
      payments: {
        kind: "table",
        table: "payments",
        link: "period_id",
        amount: "amount",
        paidAt: "paid_at",
        method: { column: "method", values: { "*": "online" } },
        reference: "payment_ref",
        refunded: "refunded",
        provider: "provider",
        currency: "currency",
        voided: "voided",
        // Sale evidence (LA16) and dated money events (LA21): written by Adminium alone.
        country: "country",
        fee: "fee",
        events: { table: "money_events", payment: "payment_id", ref: "ref", kind: "kind", amount: "amount", at: "at", currency: "currency", source: "source" },
      },
      status: { column: "state", paid: "paid", refunded: "refunded", from: ["due"] },
      customerEmail: "holder_email",
      payableWhen: [{ column: "state", eq: "due" }],
      returnTo: MEMBERSHIP_RETURN,
      receipt: "engine",
      instantOnly: true,
    },
    // A course or a bundle bought on the school's pages (S5, the purchase door): paid in full online, by the buyer, or
    // by the guardian whose yes made it theirs (D39). A minor's own purchase has no pay link.
    {
      table: "purchases",
      label: "ref",
      amount: { column: "price" },
      currency: { column: "currency" },
      due: { column: "due" },
      payments: {
        kind: "table",
        table: "payments",
        link: "purchase_id",
        amount: "amount",
        paidAt: "paid_at",
        method: { column: "method", values: { "*": "online" } },
        reference: "payment_ref",
        refunded: "refunded",
        provider: "provider",
        currency: "currency",
        voided: "voided",
        country: "country",
        fee: "fee",
        events: { table: "money_events", payment: "payment_id", ref: "ref", kind: "kind", amount: "amount", at: "at", currency: "currency", source: "source" },
      },
      status: { column: "state", paid: "paid", refunded: "refunded", from: ["waiting"] },
      // The buyer withdraws online (S20s, D55, LA26): within 14 days of the payment, unless the right was given up;
      // Adminium writes the withdrawal, closes the course and starts the refund of what the purchase gives back.
      withdraw: {
        table: "withdrawals",
        link: "purchase_id",
        within: { days: 14, from: "paid_at" },
        refund: "refund",
        kept: "kept",
        noRight: { column: "no_right", filled: true },
        state: { column: "state", to: "withdrawn" },
      },
      customerEmail: "payer_email",
      payableWhen: [
        { column: "state", eq: "waiting" },
        { column: "pay_open", eq: 1 },
      ],
      returnTo: PURCHASE_RETURN,
      receipt: "engine",
    },
    // A fee's invoice (O5), on the Invoices shape: paid online from its pay link, or recorded by hand by finance. Its
    // receipt is the school's own mail (`payment-receipt`, for either way of paying), so Adminium sends none beside it.
    { table: "fee_invoices", shape: true, returnTo: PURCHASE_RETURN, receipt: "app" },
  ],
};
