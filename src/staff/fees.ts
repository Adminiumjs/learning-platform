/**
 * O5 on a live install: the school's invoices and credit notes, the Fees part's own tables on the Invoices add-on's
 * `invoice@3` shape (`manifest/tables/fees.ts`). Adminium keeps their numbers, totals and balance; O5 reads them and
 * records a payment made outside (a bank transfer, cash) as a row of the invoice's payments, which lowers the balance.
 */
import type { Row, SampleExtra, StaffPort } from "./port.ts";

type Invoice = SampleExtra["invoices"][number] & { key?: string; pause?: boolean; balance?: number; term?: string | null };
type CreditNote = SampleExtra["creditNotes"][number];
export interface FeesBlock {
  invoices: Invoice[];
  creditNotes: CreditNote[];
  pauseOverdue: boolean;
}

const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const day = (v: unknown) => (str(v) === null ? null : String(v).slice(0, 10));

/** What O5 calls the ways a payment is recorded, and the shape's word for each. */
export const SHAPE_WAY = { bank: "bank-transfer", cash: "cash", other: "other" } as const;

/** O5's block from the Fees tables as this person reads them; null while the Fees part is off (no Invoices here). */
export async function loadFees(port: StaffPort): Promise<FeesBlock | null> {
  if (!port.me().can("fee_invoices", "read")) return null;
  const [invoices, lines, payments, credits, people] = await Promise.all([
    port.rows("fee_invoices"),
    port.rows("fee_invoice_lines"),
    port.rows("fee_invoice_payments"),
    port.rows("fee_credit_notes"),
    port.rows("people").catch(() => [] as Row[]),
  ]);
  const nameOf = (id: unknown) => str(people.find((p) => String(p["id"]) === String(id))?.["name"]);
  const sent = invoices.filter((i) => i["status"] !== "void" && i["status"] !== "draft");
  return {
    invoices: sent.map((i) => {
      const mine = payments.filter((p) => String(p["document_id"]) === String(i["id"]) && p["voided"] !== true).sort((a, b) => String(a["paid_on"]).localeCompare(String(b["paid_on"])));
      const last = mine.at(-1);
      const paidUp = num(i["total"]) > 0 && num(i["balance"]) <= 0;
      const first = lines.filter((l) => String(l["document_id"]) === String(i["id"])).sort((a, b) => num(a["position"]) - num(b["position"]))[0];
      return {
        key: String(i["id"]),
        no: str(i["number"]) ?? `#${String(i["id"])}`,
        to: nameOf(i["buyer_id"]) ?? nameOf(i["student_id"]) ?? "",
        student: nameOf(i["student_id"]),
        what: str(first?.["description"]) ?? "",
        amount: num(i["total"]),
        state: paidUp ? ("paid" as const) : ("due" as const),
        due: day(i["due_on"]),
        paid: paidUp ? day(last?.["paid_on"]) : null,
        way: paidUp ? str(last?.["method"]) : null,
        reverseCharge: i["tax_note"] === "reverse-charge",
        seats: null,
        perSeat: null,
        recordedBy: paidUp ? str(last?.["recorded_by"]) : null,
        place: null,
        vatNo: str(i["buyer_tax_id"]),
        pause: i["pause_overdue"] === true || i["pause_overdue"] === 1,
        balance: num(i["balance"]),
        term: str(i["term_id"]),
      };
    }),
    creditNotes: credits.map((c) => ({
      no: str(c["number"]) ?? `#${String(c["id"])}`,
      invoice: str(invoices.find((i) => String(i["id"]) === String(c["document_id"]))?.["number"]) ?? "",
      amount: num(c["amount"]),
      date: day(c["issued_on"]) ?? "",
      why: str(c["reason"]) ?? "",
    })),
    pauseOverdue: sent.some((i) => i["pause_overdue"] === true || i["pause_overdue"] === 1),
  };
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
