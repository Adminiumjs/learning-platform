/**
 * O5 FEES ON THE INVOICES SHAPE, ON A BUILT ADMINIUM 0.4.2, ON EVERY ENGINE (plan 92; CR-INV-1, CR-INV-2).
 *
 * Tessera installed with the Invoices add-on: the Fees part's tables are built on `invoices/invoice@3`, so Adminium
 * numbers each invoice, works out its total and balance, and lowers the balance as payments are recorded. Finance
 * sends a term's invoice, records a payment made by bank transfer (O5), and adds a credit note for money given back,
 * never more than was paid; the office reads and records nothing.
 *
 * Runs where `contract.test.ts` runs, with the Invoices add-on built (`INVOICES_ADD_ON`); four ports from
 * `FEES_PORT_BASE` (5251).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { recordPayment } from "../screens/staff/Fees.tsx";
import { loadFees } from "../staff/fees.ts";
import type { Row } from "../staff/port.ts";
import { INVOICES_ADD_ON, invoicesMissing, packAddOn } from "../testing/addOns.ts";
import { ENGINES, missing, serverVersion } from "../testing/contract-harness.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing() ?? invoicesMissing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1" && missing() !== null) throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["FEES_PORT_BASE"] ?? 5251);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const cents = (v: unknown) => Math.round(Number(v) * 100);

describe.skipIf(why !== null)(`O5 fees on the Invoices shape on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_fees_${engine}${SUFFIX}`, { addOns: [packAddOn(INVOICES_ADD_ON)] });
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("finance sends a term's invoice, numbered by Adminium; a bank transfer recorded on O5 pays it; a credit note gives back no more than was paid", async () => {
        const finance = await at.port("finance");
        const people = await finance.rows("people");
        const student = people.find((p) => p["minor"] !== true)!;
        const invoice = await finance.create("fee_invoices", { buyer_id: student["id"], student_id: student["id"] });
        await finance.create("fee_invoice_lines", { document_id: invoice["id"], position: 1, description: "Teen B1 — Term 1 fee", qty: 1, rate: 360 });
        await finance.update("fee_invoices", invoice["id"] as string, { status: "sent" });
        const sent = (await finance.rows("fee_invoices")).find((i) => i["id"] === invoice["id"])!;
        expect(str(sent["number"])).not.toBe("");
        expect(cents(sent["balance"])).toBe(cents(sent["total"]));
        // O5 reads it, due.
        let fees = (await loadFees(finance))!;
        const due = fees.invoices.find((i) => i.no === sent["number"])!;
        expect([due.state, cents(due.amount), due.what, due.to]).toEqual(["due", cents(sent["total"]), "Teen B1 — Term 1 fee", str(student["name"])]);
        // The office reads the fees and records nothing.
        const office = await at.port("office");
        expect((await loadFees(office))!.invoices.some((i) => i.no === sent["number"])).toBe(true);
        await expect(office.create("fee_invoice_payments", { document_id: invoice["id"], amount: 1, method: "cash", paid_on: office.today() })).rejects.toThrow();
        // Paid by bank transfer, recorded on O5: the balance falls to nothing.
        await recordPayment(finance, due, "bank", finance.today(), t);
        const paid = (await finance.rows("fee_invoices")).find((i) => i["id"] === invoice["id"])!;
        expect([cents(paid["paid"]), cents(paid["balance"])]).toEqual([cents(sent["total"]), 0]);
        fees = (await loadFees(finance))!;
        expect(fees.invoices.find((i) => i.no === sent["number"])!.state).toBe("paid");
        // A session cancelled: a credit note for its part, numbered in its own series; never more than was paid.
        const payment = (await finance.rows("fee_invoice_payments")).find((p) => p["document_id"] === invoice["id"])!;
        await finance.create("fee_credit_notes", { document_id: invoice["id"], amount: 60, reason: "A session cancelled", payment_id: payment["id"] });
        await expect(finance.create("fee_credit_notes", { document_id: invoice["id"], amount: 1000, reason: "Too much" })).rejects.toThrow();
        fees = (await loadFees(finance))!;
        const cn = fees.creditNotes.find((c) => c.invoice === sent["number"])!;
        expect([cents(cn.amount), cn.why]).toEqual([6000, "A session cancelled"]);
        expect(cn.no).not.toBe("");
        // The invoice stays paid: a credit note never reopens it.
        expect(cents((await finance.rows("fee_invoices")).find((i: Row) => i["id"] === invoice["id"])!["balance"])).toBe(0);
      }, 180_000);
    });
  });
});
