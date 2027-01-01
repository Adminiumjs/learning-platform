/**
 * O5 on a live install: the school's invoices and credit notes, the Fees part's own tables on the Invoices add-on's
 * `invoice@4` shape (`manifest/tables/fees.ts`). Adminium keeps their numbers, totals and balance; O5 reads them and
 * records a payment made outside (a bank transfer, cash) as a row of the invoice's payments, which lowers the balance.
 */
import { billingOf, billingRow, type Billing } from "../lib/billing.ts";
import type { HeldReason, Row, SampleExtra, StaffPort } from "./port.ts";

type Invoice = SampleExtra["invoices"][number] & { key?: string; pause?: boolean; balance?: number; term?: string | null };
type CreditNote = SampleExtra["creditNotes"][number];
export interface FeesBlock {
  invoices: Invoice[];
  creditNotes: CreditNote[];
  pauseOverdue: boolean;
  /** Invoices written and not sent. */
  drafts: Draft[];
  /** The invoices' e-mails that did not go out. */
  failed: FailedMail[];
  /** Whom a minor's invoice may bill instead: their parents and guardians first, where this person may read them. */
  adults: { id: string; name: string; guardianOf: string[] }[];
}
/** An invoice not sent yet: whom it bills, what for, and whom it is made out to as the person's record says now. */
export interface Draft {
  /** The person is under age: no e-mail about an invoice goes to them, and somebody grown up is billed instead. */
  minor: boolean;
  /** Seats bought for a company the person's own record doesn't name: its details are this invoice's, never the person's. */
  forCompany: boolean;
  key: string;
  personId: string | null;
  /** The person billed, and what they are to be named by when the invoice is not a business's. */
  to: string;
  what: string;
  amount: number;
  /** Null while nothing names one: it is sent in the school's own. */
  currency: string | null;
  lines: number;
  billing: Billing;
  about: About;
}
/** What the invoice says of the service itself: the buyer's order number, and from when to when it was given (day or ""). */
export interface About {
  order: string;
  from: string;
  to: string;
}
/** An invoice's e-mail Adminium could not send: why, the address it was written to, and the person's own as it is now. */
export interface FailedMail {
  id: string;
  /** The invoice's row and number. */
  invoiceId: string;
  invoice: string;
  /** The e-mail that carries the invoice itself; Adminium writes that one again where the person's address moved. */
  carries: boolean;
  reminder: boolean;
  /** The receipt for one of the invoice's payments. */
  receipt: boolean;
  /** Written to somebody under age: it goes nowhere. */
  minor: boolean;
  to: string | null;
  now: string | null;
  why: string | null;
  paid: boolean;
}

const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const day = (v: unknown) => (str(v) === null ? null : String(v).slice(0, 10));

/** What O5 calls the ways a payment is recorded, and the shape's word for each. */
export const SHAPE_WAY = { bank: "bank-transfer", cash: "cash", other: "other" } as const;

/** O5's block from the Fees tables as this person reads them; null while the Fees part is off (no Invoices here). */
export async function loadFees(port: StaffPort): Promise<FeesBlock | null> {
  if (!port.me().can("fee_invoices", "read")) return null;
  const [invoices, lines, payments, credits, people, mails, written, seats, terms, links] = await Promise.all([
    port.rows("fee_invoices"),
    port.rows("fee_invoice_lines"),
    port.rows("fee_invoice_payments"),
    port.rows("fee_credit_notes"),
    port.rows("people").catch(() => [] as Row[]),
    port.rows("outbox", { column: "status", is: "failed" }).catch(() => [] as Row[]),
    port.rows("outbox", { column: "kind", is: "invoice-sent" }).catch(() => [] as Row[]),
    port.rows("seats").catch(() => [] as Row[]),
    port.rows("terms").catch(() => [] as Row[]),
    port.rows("guardian_links").catch(() => [] as Row[]),
  ]);
  const nameOf = (id: unknown) => str(people.find((p) => String(p["id"]) === String(id))?.["name"]);
  const sent = invoices.filter((i) => i["status"] !== "void" && i["status"] !== "draft");
  return {
    invoices: sent.map((i) => {
      const mine = payments.filter((p) => String(p["document_id"]) === String(i["id"]) && p["voided"] !== true).sort((a, b) => String(a["paid_on"]).localeCompare(String(b["paid_on"])));
      const last = mine.at(-1);
      const paidUp = num(i["total"]) > 0 && num(i["balance"]) <= 0;
      const first = lines.filter((l) => String(l["document_id"]) === String(i["id"])).sort((a, b) => num(a["position"]) - num(b["position"]))[0];
      const bought = seats.find((s) => String(s["invoice_id"]) === String(i["id"]));
      return {
        key: String(i["id"]),
        no: str(i["number"]) ?? `#${String(i["id"])}`,
        to: str(i["billed_to"]) ?? nameOf(i["buyer_id"]) ?? nameOf(i["student_id"]) ?? "",
        student: nameOf(i["student_id"]),
        what: str(first?.["description"]) ?? "",
        amount: num(i["total"]),
        state: paidUp ? ("paid" as const) : ("due" as const),
        due: day(i["due_on"]),
        paid: paidUp ? day(last?.["paid_on"]) : null,
        way: paidUp ? str(last?.["method"]) : null,
        reverseCharge: i["tax_note"] === "reverse-charge",
        seats: bought === undefined ? null : num(bought["count"]),
        perSeat: bought === undefined ? null : num(first?.["rate"]),
        recordedBy: paidUp ? str(last?.["recorded_by"]) : null,
        place: [str(i["buyer_city"]), str(i["buyer_country"])].filter((x) => x !== null).join(", ") || null,
        vatNo: str(i["buyer_tax_id"]),
        pause: i["pause_overdue"] === true || i["pause_overdue"] === 1,
        balance: num(i["balance"]),
        currency: str(i["currency"]),
        term: str(i["term_id"]),
      };
    }),
    creditNotes: [...credits].sort((a, b) => num(b["id"]) - num(a["id"])).map((c) => ({
      key: String(c["id"]),
      no: str(c["number"]) ?? `#${String(c["id"])}`,
      invoice: str(invoices.find((i) => String(i["id"]) === String(c["document_id"]))?.["number"]) ?? "",
      amount: num(c["amount"]),
      currency: str(c["currency"]),
      date: day(c["issued_on"]) ?? "",
      why: str(c["reason"]) ?? "",
    })),
    pauseOverdue: sent.some((i) => i["pause_overdue"] === true || i["pause_overdue"] === 1),
    drafts: invoices
      .filter((i) => i["status"] === "draft")
      .map((i) => {
        const mine = lines.filter((l) => String(l["document_id"]) === String(i["id"])).sort((a, b) => num(a["position"]) - num(b["position"]));
        const person = people.find((p) => String(p["id"]) === String(i["buyer_id"]));
        const seat = seats.find((s) => String(s["invoice_id"]) === String(i["id"]));
        const theirs = billingOf(person ?? {});
        const forCompany = seat !== undefined && theirs.company === "" && str(seat["company"]) !== null;
        // A fee of a term is for that term's days, unless the invoice says others.
        const term = str(i["service_from"]) === null && str(i["service_to"]) === null ? terms.find((x) => str(i["term_id"]) !== null && String(x["id"]) === String(i["term_id"])) : undefined;
        return {
          key: String(i["id"]),
          personId: str(i["buyer_id"]),
          to: str(person?.["name"]) ?? "",
          what: str(i["title"]) ?? str(mine[0]?.["description"]) ?? "",
          amount: num(i["total"]),
          currency: str(i["currency"]),
          lines: mine.length,
          minor: isMinor(person),
          forCompany,
          billing: forCompany ? ofCompany(i, seat, person) : theirs,
          about: { order: str(i["order_number"]) ?? "", from: day(term?.["starts_on"] ?? i["service_from"]) ?? "", to: day(term?.["ends_on"] ?? i["service_to"]) ?? "" },
        };
      }),
    failed: mails.flatMap((m): FailedMail[] => {
      // A receipt names its payment, and the payment its invoice.
      const receipt = m["kind"] === "payment-receipt";
      const of = str(m["invoice_id"]) ?? str(payments.find((p) => receipt && String(p["id"]) === String(m["payment_id"]))?.["document_id"]);
      const invoice = sent.find((i) => of !== null && String(i["id"]) === of);
      const reminder = String(m["kind"]).startsWith("invoice-rung-");
      if (invoice === undefined) return [];
      const paid = num(invoice["total"]) > 0 && num(invoice["balance"]) <= 0;
      // The invoice's e-mail was written again since: that one says how it went.
      if (written.some((w) => m["kind"] === "invoice-sent" && String(w["invoice_id"]) === String(invoice["id"]) && Number(w["id"]) > Number(m["id"]))) return [];
      // Nobody is reminded of an invoice that is paid.
      if (reminder && paid) return [];
      return [
        {
          id: String(m["id"]),
          invoiceId: String(invoice["id"]),
          carries: m["kind"] === "invoice-sent",
          minor: isMinor(people.find((p) => String(p["id"]) === String(m["person_id"]))),
          invoice: str(invoice["number"]) ?? `#${String(invoice["id"])}`,
          reminder,
          receipt,
          to: str(m["to_address"]),
          now: str(people.find((p) => String(p["id"]) === String(m["person_id"]))?.["email"]),
          why: str(m["error"]),
          paid,
        },
      ];
    }),
    adults: people
      .filter((p) => !isMinor(p) && str(p["name"]) !== null && p["state"] !== "blocked")
      .map((p) => ({
        id: String(p["id"]),
        name: String(p["name"]),
        guardianOf: links.filter((k) => k["state"] === "active" && String(k["guardian_id"]) === String(p["id"])).map((k) => String(k["student_id"])),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

const isMinor = (person: Row | undefined): boolean => person?.["minor"] === true || person?.["minor"] === 1;

/**
 * A company that bought seats, as this invoice already says it, else as it was typed with the purchase. Its address was
 * not asked then: it is empty, never the private one of the person who ordered.
 */
function ofCompany(invoice: Row, seat: Row, person: Row | undefined): Billing {
  // Moved to another buyer since its details were written: they are the former one's, and its name is the new person's.
  const moved = str(invoice["billed_to"]) === str(person?.["name"]) || (str(invoice["buyer_at"]) !== null && str(invoice["details_at"]) !== null && Date.parse(String(invoice["buyer_at"])) > Date.parse(String(invoice["details_at"])));
  if (!moved && (invoice["buyer_private"] === false || invoice["buyer_private"] === 0)) {
    return {
      business: true,
      company: str(invoice["billed_to"]) ?? "",
      street: str(invoice["buyer_street"]) ?? "",
      postcode: str(invoice["buyer_postcode"]) ?? "",
      city: str(invoice["buyer_city"]) ?? "",
      country: str(invoice["buyer_country"]) ?? "",
      taxId: str(invoice["buyer_tax_id"]) ?? "",
      reference: str(invoice["buyer_reference"]) ?? "",
    };
  }
  return { business: true, company: str(seat["company"]) ?? "", street: "", postcode: "", city: "", country: str(seat["company_country"]) ?? "", taxId: str(seat["vat_number"]) ?? "", reference: "" };
}

/** What an invoice keeps of whom it is made out to (a private buyer by the name given), and of the service. */
export const onInvoice = (billing: Billing, name: string, about: About): Row => {
  const row = billingRow(billing);
  return {
    billed_to: row["bill_company"] ?? name,
    buyer_tax_id: row["bill_tax_id"],
    buyer_street: row["bill_street"],
    buyer_postcode: row["bill_postcode"],
    buyer_city: row["bill_city"],
    buyer_country: row["bill_country"],
    buyer_private: !billing.business,
    buyer_reference: row["bill_reference"],
    order_number: about.order.trim() === "" ? null : about.order.trim(),
    service_from: about.from === "" ? null : about.from,
    service_to: about.to === "" ? null : about.to,
  };
};

/** The details in one save, said to be this buyer's also where they read as the ones before did (`details_said_at`). */
const theirs = (draft: Draft, billing: Billing, about: About): Row => ({ ...onInvoice(billing, draft.to, about), details_said_at: new Date().toISOString() });

/** An invoice nothing names a currency on takes the school's own, the one its payments are charged in. */
const inCurrency = (port: StaffPort, draft: Draft): Row => (draft.currency === null ? { currency: port.currency() } : {});

/** The details typed for a draft: written on it, and kept on the person for their next one (a company they only ordered for is not). */
export async function saveBilling(port: StaffPort, draft: Draft, billing: Billing, about: About = draft.about): Promise<void> {
  if (draft.personId !== null && !draft.forCompany) await port.update("people", draft.personId, billingRow(billing));
  await port.update("fee_invoices", draft.key, { ...theirs(draft, billing, about), ...inCurrency(port, draft) });
}

/** Bill somebody else than the draft does: Adminium writes that person's name on it, and the window their details. */
export const billInstead = (port: StaffPort, draft: Draft, personId: string) => port.update("fee_invoices", draft.key, { buyer_id: Number(personId) });

/** Send a draft: the details go in the same save that locks it. Its e-mail follows by itself. */
export const sendInvoice = (port: StaffPort, draft: Draft, billing: Billing, about: About = draft.about) => port.update("fee_invoices", draft.key, { ...theirs(draft, billing, about), ...inCurrency(port, draft), status: "sent" });

/** What the window has already told its reader: a second press sends the invoice in spite of it. */
export interface Told {
  hints: readonly HeldReason[];
  minor: boolean;
}
/** What came of a press of Send: it went, or why it stayed a draft. */
export type Sending = { sent: true } | { sent: false; lacks: HeldReason[]; hints: HeldReason[]; minor: boolean; changed?: true };

/** Whether the draft is still one, and still bills whom the window shows: its details are that person's and nobody else's. */
async function stillTheirs(port: StaffPort, draft: Draft): Promise<boolean> {
  const [now] = await port.rows("fee_invoices", { column: "id", is: draft.key });
  return now !== undefined && now["status"] === "draft" && str(now["buyer_id"]) === draft.personId;
}

const same = (a: HeldReason, b: HeldReason) => a.code === b.code && JSON.stringify(a.text) === JSON.stringify(b.text);

/**
 * One press of Send. A minor is billed only on a second press. Then the details are kept and Adminium is asked what the
 * invoice still lacks: something it needs stops it every time, something worth a look only until it was shown. One that
 * somebody moved to another buyer since the window opened stays as it is: nothing of the former one is written on it.
 */
export async function pressSend(port: StaffPort, draft: Draft, billing: Billing, about: About, told: Told): Promise<Sending> {
  if (draft.minor && !told.minor) return { sent: false, lacks: [], hints: [], minor: true };
  const changed: Sending = { sent: false, lacks: [], hints: [], minor: false, changed: true };
  if (!(await stillTheirs(port, draft))) return changed;
  await saveBilling(port, draft, billing, about);
  const { reasons, hints } = await port.invoiceCheck(draft.key);
  if (reasons.length > 0 || !hints.every((h) => told.hints.some((shown) => same(shown, h)))) return { sent: false, lacks: reasons, hints, minor: draft.minor };
  if (!(await stillTheirs(port, draft))) return changed;
  await sendInvoice(port, draft, billing, about);
  return { sent: true };
}

/** `run`, but never twice at once: a press while the one before still works does nothing. */
export function oneAtATime(): (run: () => Promise<void>) => Promise<void> {
  let running = false;
  return async (run) => {
    if (running) return;
    running = true;
    try {
      await run();
    } finally {
      running = false;
    }
  };
}

/** Whether the person has another address now than the one the e-mail was written to. */
export const moved = (mail: FailedMail): boolean => mail.now !== null && mail.to !== null && mail.now.trim().toLowerCase() !== mail.to.trim().toLowerCase();

/** One that can't be sent again: to somebody under age, or a reminder or receipt whose person has another address now. */
export const stuck = (mail: FailedMail): boolean => mail.minor || (moved(mail) && !mail.carries);

/**
 * Send a failed e-mail again. To the address it was written to, it goes back in the queue. Nobody types another one:
 * where the person's address moved, Adminium writes the invoice's e-mail anew, to the one they have now. The failed one
 * stays as it is; a later one of the same invoice takes it off the list (`loadFees`).
 */
export async function sendAgain(port: StaffPort, mail: FailedMail): Promise<void> {
  if (!moved(mail)) {
    await port.update("outbox", mail.id, { status: "queued" });
    return;
  }
  await port.update("fee_invoices", mail.invoiceId, { mail_again_at: new Date().toISOString() });
}

/** D38 on live: the fee's invoices pause access while overdue, or stop pausing (the switch stays writable once sent). */
export const pauseFees = (port: StaffPort, invoiceKeys: string[], on: boolean) => Promise.all(invoiceKeys.map((key) => port.update("fee_invoices", key, { pause_overdue: on })));

/** O8's fees outstanding on live: what is still to pay on the term's sent invoices (all of them when none names a term). */
export function outstanding(invoices: readonly Invoice[], termId: string | null): { amount: number; invoices: Invoice[] } {
  const named = invoices.some((i) => i.term !== undefined && i.term !== null);
  const due = invoices.filter((i) => i.state === "due" && (!named || termId === null || i.term === termId));
  return { amount: due.reduce((a, i) => a + (i.balance ?? i.amount), 0), invoices: due };
}

/** Live: a payment made outside, written to the invoice's payments; the shape lowers its balance. */
export const filePayment = (port: StaffPort, invoiceKey: string, amount: number, way: keyof typeof SHAPE_WAY, on: string) =>
  port.create("fee_invoice_payments", { document_id: Number(invoiceKey), amount, method: SHAPE_WAY[way], paid_on: on });
