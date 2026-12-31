/**
 * O5 on a live install: the school's invoices and credit notes, the Fees part's own tables on the Invoices add-on's
 * `invoice@4` shape (`manifest/tables/fees.ts`). Adminium keeps their numbers, totals and balance; O5 reads them and
 * records a payment made outside (a bank transfer, cash) as a row of the invoice's payments, which lowers the balance.
 */
import { billingOf, billingRow, type Billing } from "../lib/billing.ts";
import type { Row, SampleExtra, StaffPort } from "./port.ts";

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
}
/** An invoice not sent yet: whom it bills, what for, and whom it is made out to as the person's record says now. */
export interface Draft {
  key: string;
  personId: string | null;
  /** The person billed, and what they are to be named by when the invoice is not a business's. */
  to: string;
  what: string;
  amount: number;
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
  invoice: string;
  reminder: boolean;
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
  const [invoices, lines, payments, credits, people, mails, seats, terms] = await Promise.all([
    port.rows("fee_invoices"),
    port.rows("fee_invoice_lines"),
    port.rows("fee_invoice_payments"),
    port.rows("fee_credit_notes"),
    port.rows("people").catch(() => [] as Row[]),
    port.rows("outbox", { column: "status", is: "failed" }).catch(() => [] as Row[]),
    port.rows("seats").catch(() => [] as Row[]),
    port.rows("terms").catch(() => [] as Row[]),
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
        term: str(i["term_id"]),
      };
    }),
    creditNotes: [...credits].sort((a, b) => num(b["id"]) - num(a["id"])).map((c) => ({
      key: String(c["id"]),
      no: str(c["number"]) ?? `#${String(c["id"])}`,
      invoice: str(invoices.find((i) => String(i["id"]) === String(c["document_id"]))?.["number"]) ?? "",
      amount: num(c["amount"]),
      date: day(c["issued_on"]) ?? "",
      why: str(c["reason"]) ?? "",
    })),
    pauseOverdue: sent.some((i) => i["pause_overdue"] === true || i["pause_overdue"] === 1),
    drafts: invoices
      .filter((i) => i["status"] === "draft")
      .map((i) => {
        const mine = lines.filter((l) => String(l["document_id"]) === String(i["id"])).sort((a, b) => num(a["position"]) - num(b["position"]));
        const person = people.find((p) => String(p["id"]) === String(i["buyer_id"]));
        // A fee of a term is for that term's days, unless the invoice says others.
        const term = str(i["service_from"]) === null && str(i["service_to"]) === null ? terms.find((x) => str(i["term_id"]) !== null && String(x["id"]) === String(i["term_id"])) : undefined;
        return {
          key: String(i["id"]),
          personId: str(i["buyer_id"]),
          to: str(person?.["name"]) ?? "",
          what: str(i["title"]) ?? str(mine[0]?.["description"]) ?? "",
          amount: num(i["total"]),
          lines: mine.length,
          billing: forSeats(billingOf(person ?? {}), seats.find((s) => String(s["invoice_id"]) === String(i["id"]))),
          about: { order: str(i["order_number"]) ?? "", from: day(term?.["starts_on"] ?? i["service_from"]) ?? "", to: day(term?.["ends_on"] ?? i["service_to"]) ?? "" },
        };
      }),
    failed: mails.flatMap((m): FailedMail[] => {
      const invoice = sent.find((i) => str(m["invoice_id"]) !== null && String(i["id"]) === String(m["invoice_id"]));
      const reminder = String(m["kind"]).startsWith("invoice-rung-");
      if (invoice === undefined) return [];
      const paid = num(invoice["total"]) > 0 && num(invoice["balance"]) <= 0;
      // Nobody is reminded of an invoice that is paid.
      if (reminder && paid) return [];
      return [
        {
          id: String(m["id"]),
          invoice: str(invoice["number"]) ?? `#${String(invoice["id"])}`,
          reminder,
          to: str(m["to_address"]),
          now: str(people.find((p) => String(p["id"]) === String(m["person_id"]))?.["email"]),
          why: str(m["error"]),
          paid,
        },
      ];
    }),
  };
}

/** The company typed with a seat purchase, where the person's record names none: typed once is enough. */
function forSeats(billing: Billing, seat: Row | undefined): Billing {
  if (seat === undefined || billing.company !== "") return billing;
  return { ...billing, business: true, company: str(seat["company"]) ?? "", taxId: billing.taxId || (str(seat["vat_number"]) ?? ""), country: billing.country || (str(seat["company_country"]) ?? "") };
}

/** What an invoice says of whom it is made out to: kept on it, so it goes on saying it whatever the person changes. */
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

/** The details typed for a draft: kept on the person for the next invoice, and written on this one. */
export async function saveBilling(port: StaffPort, draft: Draft, billing: Billing, about: About = draft.about): Promise<void> {
  if (draft.personId !== null) await port.update("people", draft.personId, billingRow(billing));
  await port.update("fee_invoices", draft.key, onInvoice(billing, draft.to, about));
}

/** Send a draft: the details go in the same save that locks it. Its e-mail follows by itself. */
export const sendInvoice = (port: StaffPort, draft: Draft, billing: Billing, about: About = draft.about) => port.update("fee_invoices", draft.key, { ...onInvoice(billing, draft.to, about), status: "sent" });

/** Whether the person has another address now than the one the e-mail was written to. */
export const moved = (mail: FailedMail): boolean => mail.now !== null && mail.to !== null && mail.now.trim().toLowerCase() !== mail.to.trim().toLowerCase();

/**
 * Put a failed e-mail back in the queue, to the person's address as it is now. Adminium keeps a reminder's address as it
 * was written, so one whose person moved is not sent again (`Fees.tsx` says so instead).
 */
export const sendAgain = (port: StaffPort, mail: FailedMail) => port.update("outbox", mail.id, { status: "queued", ...(moved(mail) ? { to_address: mail.now } : {}) });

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
