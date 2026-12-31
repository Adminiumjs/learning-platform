/**
 * O5 Fees on the sample (the Invoices add-on's invoices as the comps draw them): Teen B1's term, an outside payment
 * recorded, the pause switch, the credit note and the B2B card. On live, the Fees part's tables on the Invoices shape
 * (CR-INV-1/2): `fees.contract.test.ts` proves them on a built Adminium.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { loadFees, moved, saveBilling, sendAgain, sendInvoice } from "../../staff/fees.ts";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import { liveFees } from "../../dev/liveFees.ts";
import Fees, { feeGroups, recordPayment, totals } from "./Fees.tsx";

const t = translator("en-US");

describe("O5's reading", () => {
  it("Teen B1's term: 12 invoices, €4,320.00, 11 paid, 1 due; the company's seats apart", () => {
    const groups = feeGroups(sampleStaff("beatriz").extra!.invoices);
    expect(groups.map((g) => g.what)).toEqual(["Teen B1 · Term 1 fee"]);
    expect(totals(groups[0]!.invoices)).toEqual({ n: 12, amount: 4320, paid: 11, due: 1 });
  });
});

describe("O5's writes, as finance", () => {
  it("records Duarte's fee paid by bank transfer: a payment row, the invoice paid", async () => {
    const port = sampleStaff("beatriz");
    const inv = port.extra!.invoices.find((i) => i.student === "Duarte Sousa")!;
    const before = (await port.rows("payments")).length;
    await expect(recordPayment(port, inv, "bank", "2026-12-01", t)).rejects.toThrow("today or before");
    await recordPayment(port, inv, "bank", "2026-10-13", t);
    const rows = await port.rows("payments");
    expect(rows).toHaveLength(before + 1);
    expect(rows.at(-1)).toMatchObject({ amount: 360, method: "bank", currency: "EUR" });
    expect(inv).toMatchObject({ state: "paid", paid: "2026-10-13", recordedBy: "beatriz" });
    await expect(recordPayment(port, inv, "bank", "2026-10-13", t)).rejects.toThrow("already paid");
  });
});

describe("O5 on live, on the Invoices shape (CR-INV-1, CR-INV-2)", () => {
  it("reads the sent invoices (never a draft) and the credit notes, paid where the balance is nothing", async () => {
    const fees = (await loadFees(liveFees().port))!;
    expect(fees.invoices.map((i) => [i.no, i.to, i.student, i.what, i.amount, i.state, i.due])).toEqual([
      ["INV-0001", "Ana Sousa", "Duarte Sousa", "Teen B1 · Term 1 fee", 360, "due", "2026-10-20"],
      ["INV-0002", "Duarte Sousa", "Duarte Sousa", "Workbook", 120, "paid", "2026-10-01"],
    ]);
    expect(fees.invoices[1]).toMatchObject({ paid: "2026-09-30", way: "cash", recordedBy: "Beatriz" });
    expect(fees.creditNotes).toEqual([{ key: "9", no: "CN-0001", invoice: "INV-0002", amount: 20, date: "2026-10-02", why: "A session cancelled" }]);
  });
  it("is nothing for a person who can't read the Fees tables (the part off, no Invoices)", async () => {
    expect(await loadFees(liveFees(false).port)).toBeNull();
  });
  it("marks an invoice paid: a row of its payments, in the shape's word for the way", async () => {
    const { port, made } = liveFees();
    const inv = (await loadFees(port))!.invoices[0]!;
    await recordPayment(port, inv, "bank", "2026-10-13", t);
    expect(made).toEqual([["fee_invoice_payments", { document_id: 1, amount: 360, method: "bank-transfer", paid_on: "2026-10-13" }]]);
    expect(inv.state).toBe("paid");
    await expect(recordPayment(port, inv, "bank", "2026-10-13", t)).rejects.toThrow("already paid");
  });
  it("lists the invoices' e-mails that failed, no reminder of a paid one, and sends one again to the address as it is now", async () => {
    const { port, made } = liveFees();
    const { failed } = (await loadFees(port))!;
    expect(failed.map((m) => [m.id, m.invoice, m.reminder, m.paid, moved(m)])).toEqual([
      ["21", "INV-0001", false, false, true],
      ["23", "INV-0002", false, true, false],
      ["25", "INV-0001", true, false, true],
    ]);
    await sendAgain(port, failed[0]!);
    await sendAgain(port, failed[1]!);
    expect(made).toEqual([
      ["outbox/21", { status: "queued", to_address: "ana@example.com" }],
      ["outbox/23", { status: "queued" }],
    ]);
  });
});

describe("O5 sends a draft with whom it is made out to", () => {
  it("lists a draft with the company typed at the seat purchase, where the person's record names none", async () => {
    const [draft, ...none] = (await loadFees(liveFees().port))!.drafts;
    expect(none).toEqual([]);
    expect(draft).toMatchObject({ key: "3", to: "Duarte Sousa", what: "Term 2 fee", amount: 50, lines: 1, billing: { business: true, company: "Harbour GmbH", taxId: "DE000000000", country: "DE" } });
  });
  it("keeps the details on the person and on the invoice, and sends them in the save that locks it", async () => {
    const { port, made } = liveFees();
    const draft = (await loadFees(port))!.drafts[0]!;
    const billing = { ...draft.billing, street: " Kai 1 ", postcode: "20457", city: "Hamburg" };
    const about = { order: " PO-7 ", from: "2026-09-14", to: "" };
    await saveBilling(port, draft, billing, about);
    await sendInvoice(port, draft, billing, about);
    const said = { billed_to: "Harbour GmbH", buyer_tax_id: "DE000000000", buyer_street: "Kai 1", buyer_postcode: "20457", buyer_city: "Hamburg", buyer_country: "DE", buyer_private: false, buyer_reference: null, order_number: "PO-7", service_from: "2026-09-14", service_to: null };
    expect(made[0]).toEqual(["people/7", { bill_business: true, bill_company: "Harbour GmbH", bill_street: "Kai 1", bill_postcode: "20457", bill_city: "Hamburg", bill_country: "DE", bill_tax_id: "DE000000000", bill_reference: null }]);
    expect(made[1]).toEqual(["fee_invoices/3", said]);
    expect(made[2]).toEqual(["fee_invoices/3", { ...said, status: "sent" }]);
  });
  it("names the person, and nothing of a business, where they buy privately", async () => {
    const { port, made } = liveFees();
    const draft = (await loadFees(port))!.drafts[0]!;
    await sendInvoice(port, draft, { ...draft.billing, business: false });
    expect(made).toHaveLength(1);
    expect(made[0]![1]).toMatchObject({ billed_to: "Duarte Sousa", buyer_tax_id: null, buyer_private: true, buyer_country: "DE", status: "sent" });
  });
});

describe("O5 board", () => {
  it("draws the comp", () => {
    const port = sampleStaff("beatriz");
    staff.set({ port, school: "Tessera Languages" });
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Fees port={port} />
      </I18nProvider>,
    );
    for (const s of ["Fees", "2026/27 · Term 1", "Teen B1 Term 1: 12 invoices, €4,320.00, 11 paid, 1 due", "TSR-2026-0141", "Leo Santos", "€360.00", "Paid", "and 6 more", "Pause access while this fee is overdue", "Off by default. The student keeps their work and grades."]) expect(out).toContain(s);
    for (const s of ["Credit note", "TSR-CN-2026-0004", "For ", "TSR-2026-0142", "Maya Costa", "€120.00", "Started two weeks late (Mon 28 Sep)", "The invoice stays paid; the credit note is sent with the refund."]) expect(out).toContain(s);
    for (const s of ["B2B invoice", "TSR-2026-0130", "Harbourline Logística S.L.", "Vigo, Spain", "ES-B00000000", "seats ×", "€99.00", "€990.00", "Reverse charge: VAT to be accounted for by the customer (Art. 196, VAT Directive).", "Paid · recorded by Beatriz"]) expect(out).toContain(s);
  });
});
