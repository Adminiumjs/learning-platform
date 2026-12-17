/**
 * O5 Fees on the sample (the Invoices add-on's invoices as the comps draw them): Teen B1's term, an outside payment
 * recorded, the pause switch, the credit note and the B2B card. Live waits on the add-on (CR-INV-1/2).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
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
  it.todo("reads the Invoices add-on's invoices and credit notes on live, and marks an invoice paid (CR-INV-1, CR-INV-2)");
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
