/** The Fees tables of a live install, in memory: what the unit tests and the gallery draw the live Fees page from. */
import type { HeldReason, Row, StaffPort } from "../staff/port.ts";
import { sampleStaff } from "../staff/sampleStaff.ts";

/** A live port over the Fees tables as Adminium keeps them (numbers, totals and balance worked out by the shape). */
export function liveFees(canRead = true) {
  const base = sampleStaff("beatriz");
  const tables: Record<string, Row[]> = {
    people: [
      { id: 7, name: "Duarte Sousa", email: "duarte@example.com" },
      { id: 8, name: "Ana Sousa", email: "ana@example.com", minor: false },
      { id: 9, name: "Leo Santos", email: "leo@example.com", minor: true },
      { id: 10, name: "Marta Santos", email: "marta@example.com", minor: false },
    ],
    fee_invoices: [
      { id: 1, number: "INV-0001", status: "sent", buyer_id: 8, student_id: 7, total: 360, paid: 0, balance: 360, due_on: "2026-10-20" },
      { id: 2, number: "INV-0002", status: "sent", buyer_id: 7, student_id: 7, total: 120, paid: 120, balance: 0, due_on: "2026-10-01" },
      { id: 3, number: null, title: "Term 2 fee", status: "draft", buyer_id: 7, student_id: 7, total: 50, paid: 0, balance: 50 },
      { id: 4, number: null, title: "Exam fee", status: "draft", buyer_id: 9, student_id: 9, total: 40, paid: 0, balance: 40 },
    ],
    fee_invoice_lines: [
      { id: 1, document_id: 1, position: 1, description: "Teen B1 · Term 1 fee" },
      { id: 2, document_id: 2, position: 1, description: "Workbook" },
      { id: 3, document_id: 3, position: 1, description: "Term 2" },
      { id: 4, document_id: 4, position: 1, description: "Exam" },
    ],
    fee_invoice_payments: [{ id: 5, document_id: 2, amount: 120, method: "cash", paid_on: "2026-09-30", recorded_by: "Beatriz", voided: false }],
    fee_credit_notes: [{ id: 9, number: "CN-0001", document_id: 2, amount: 20, issued_on: "2026-10-02", reason: "A session cancelled" }],
    guardian_links: [{ id: 1, guardian_id: 10, student_id: 9, state: "active" }],
    seats: [{ id: 4, buyer_id: 7, invoice_id: 3, company: "Harbour GmbH", vat_number: "DE000000000", company_country: "DE" }],
    outbox: [
      { id: 21, kind: "invoice-sent", status: "failed", invoice_id: 1, person_id: 8, to_address: "old@example.com", error: "The mail service refused it" },
      { id: 20, kind: "invoice-sent", status: "sent", invoice_id: 1, person_id: 8, to_address: "ana@example.com" },
      { id: 23, kind: "invoice-sent", status: "failed", invoice_id: 2, person_id: 7, to_address: "duarte@example.com", error: null },
      { id: 24, kind: "invoice-rung-1", status: "failed", invoice_id: 2, person_id: 7, to_address: "duarte@example.com" },
      { id: 25, kind: "invoice-rung-1", status: "failed", invoice_id: 1, person_id: 8, to_address: "old@example.com" },
      { id: 26, kind: "enrolled", status: "failed", person_id: 8, to_address: "ana@example.com" },
    ],
  };
  /** What Adminium answers when it is asked whether a draft can go; a test puts its own in. */
  const check: { reasons: HeldReason[]; hints: HeldReason[] } = { reasons: [], hints: [] };
  const made: [string, Record<string, unknown>][] = [];
  const port: StaffPort = {
    ...base,
    source: "live",
    me: () => ({ ...base.me(), can: (table: string, action: string) => (table.startsWith("fee_") ? canRead && (action === "read" || table === "fee_invoice_payments" || table === "fee_invoices") : base.me().can(table as never, action as never)) }),
    rows: async (table: string, where?: { column: string; is: string }) => (tables[table] ?? []).filter((r) => where === undefined || String(r[where.column]) === where.is),
    update: async (table: string, rowId: unknown, patch: Record<string, unknown>) => {
      made.push([`${table}/${String(rowId)}`, patch]);
      return { id: rowId, ...patch };
    },
    invoiceCheck: async (id: string) => {
      made.push([`check/${id}`, {}]);
      return { reasons: [...check.reasons], hints: [...check.hints] };
    },
    create: async (table: string, values: Record<string, unknown>) => {
      made.push([table, values]);
      return { id: 99, ...values };
    },
  } as StaffPort;
  return { port, made, tables, check };
}
