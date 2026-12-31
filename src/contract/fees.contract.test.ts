/**
 * O5 FEES ON THE INVOICES SHAPE, ON A BUILT ADMINIUM 0.4.2, ON EVERY ENGINE (plan 92; CR-INV-1, CR-INV-2).
 *
 * Tessera installed with the Invoices add-on: the Fees part's tables are built on `invoices/invoice@4`, so Adminium
 * numbers each invoice, works out its total and balance, and lowers the balance as payments are recorded. Finance
 * sends a term's invoice, records a payment made by bank transfer (O5), and adds a credit note for money given back,
 * never more than was paid; the office reads and records nothing. D38: a fee that pauses access closes the student's
 * class past its due day and opens it once paid, and the guardian who pays reads why. The money page reads only the
 * person's own invoices and credit notes.
 *
 * Runs where `contract.test.ts` runs, with the Invoices add-on built (`INVOICES_ADD_ON`); four ports from
 * `FEES_PORT_BASE` (5251).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { refFor } from "../data/doors.ts";
import { recordPayment } from "../screens/staff/Fees.tsx";
import { filePayment, loadFees, outstanding, pauseFees, saveBilling, sendInvoice as sendDraft } from "../staff/fees.ts";
import type { Row } from "../staff/port.ts";
import { INVOICES_ADD_ON, invoicesMissing, packAddOn } from "../testing/addOns.ts";
import { ENGINES, missing, serverVersion, until } from "../testing/contract-harness.ts";
import { opensOnlyFor, sendInvoice } from "../testing/invoiceMail.ts";
import { openSchool, reachable, signIn, type Learner, type School } from "../testing/learners.ts";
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
      let school: School;
      const people: Record<string, Learner> = {};
      const as = async (name: string): Promise<Learner> => (people[name] ??= await signIn(at, school, await reachable(at, name)));
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_fees_${engine}${SUFFIX}`, { addOns: [packAddOn(INVOICES_ADD_ON)] });
        school = await openSchool(at);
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
        // The payer gets the school's own receipt, once (`receipt: "app"`: Adminium sends none beside it).
        const owner = await at.port("owner");
        const receipts = async () => (await owner.rows("outbox")).filter((m) => m["kind"] === "payment-receipt" && str(m["payment_id"]) === str(payment["id"]));
        for (let n = 0; n < 40 && (await receipts()).length === 0; n += 1) await new Promise((r) => setTimeout(r, 250));
        expect((await receipts()).map((m) => str(m["person_id"]))).toEqual([str(student["id"])]);
        await finance.create("fee_credit_notes", { document_id: invoice["id"], amount: 60, reason: "A session cancelled", payment_id: payment["id"] });
        await expect(finance.create("fee_credit_notes", { document_id: invoice["id"], amount: 1000, reason: "Too much" })).rejects.toThrow();
        fees = (await loadFees(finance))!;
        const cn = fees.creditNotes.find((c) => c.invoice === sent["number"])!;
        expect([cents(cn.amount), cn.why]).toEqual([6000, "A session cancelled"]);
        expect(cn.no).not.toBe("");
        // The invoice stays paid: a credit note never reopens it.
        expect(cents((await finance.rows("fee_invoices")).find((i: Row) => i["id"] === invoice["id"])!["balance"])).toBe(0);
      }, 180_000);

      it("LA61: an invoice's reminders follow its own ladder; LA62: the invoice-sent mail is the one that carries the invoice", async () => {
        const finance = await at.port("finance");
        const owner = await at.port("owner");
        const student = (await finance.rows("people")).find((p) => p["minor"] !== true && typeof p["email"] === "string")!;
        const invoice = await finance.create("fee_invoices", { title: "Ladder check", buyer_id: student["id"], student_id: student["id"], ladder: "firm", terms: "net7" });
        await finance.create("fee_invoice_lines", { document_id: invoice["id"], position: 1, description: "Ladder check", qty: 1, rate: 50 });
        await finance.update("fee_invoices", invoice["id"] as string, { status: "sent" });
        const sent = (await finance.rows("fee_invoices")).find((i) => i["id"] === invoice["id"])!;
        const dueOn = str(sent["due_on"]).slice(0, 10);
        // Invoices' firm ladder is 1, 7 and 21 days after the due day.
        const plus = (days: number) => new Date(Date.parse(`${dueOn}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
        let rungs: Row[] = [];
        for (let n = 0; n < 40 && rungs.length < 3; n += 1) {
          rungs = (await owner.rows("outbox")).filter((m) => str(m["invoice_id"]) === str(invoice["id"]) && /^invoice-rung-/.test(str(m["kind"])));
          if (rungs.length < 3) await new Promise((r) => setTimeout(r, 250));
        }
        const dayOf = (kind: string) => str(rungs.find((m) => m["kind"] === kind)?.["due_at"]).slice(0, 10);
        expect([dayOf("invoice-rung-1"), dayOf("invoice-rung-2"), dayOf("invoice-rung-3")]).toEqual([plus(1), plus(7), plus(21)]);
        expect(rungs.every((m) => m["status"] === "held")).toBe(true);
        const mail = (await owner.rows("outbox")).find((m) => str(m["invoice_id"]) === str(invoice["id"]) && m["kind"] === "invoice-sent");
        expect(mail, "the invoice-sent message").toBeDefined();
      }, 180_000);

      it("the invoice goes out with its mail, drawn for the one it bills: they open it on their page, and nobody else does", async () => {
        const billed = await as("Aylin Demir");
        const sent = await sendInvoice(at, "Aylin Demir");
        expect(sent.mail["status"], JSON.stringify(sent.mail).slice(0, 800)).toBe("sent");
        await opensOnlyFor(at, sent, billed, await as("Rita Costa"));
      }, 240_000);

      it("D38: a fee that pauses access closes Leo's class past its due day and opens it the moment it is paid; his progress is kept; Carla, who pays, reads why", async () => {
        const owner = await at.port("owner");
        const finance = await at.port("finance");
        const all = await owner.rows("people");
        const idOf = (name: string) => str(all.find((p) => p["name"] === name)!["id"]);
        const [leoId, carlaId] = [idOf("Leo Santos"), idOf("Carla Santos")];
        const sessions = await owner.rows("sessions");
        const place = (await owner.rows("class_members")).find((m) => str(m["person_id"]) === leoId && m["left_on"] == null && sessions.some((s) => str(s["class_id"]) === str(m["class_id"])))!;
        expect(place).toBeDefined();
        const leo = await as("Leo Santos");
        const seen = async () => {
          const ref = refFor((await leo.client.config()).refs, "sessions", "read")!;
          return leo.client.list<Row>(ref, { limit: 100 }).then(
            (r) => r.data.filter((s) => str(s["class_id"]) === str(place["class_id"])).length,
            (e: unknown) => ((e as { status?: number }).status === 403 ? 0 : Promise.reject(e)),
          );
        };
        const open = await seen();
        expect(open).toBeGreaterThan(0);
        const progress = (await owner.rows("progress")).filter((p) => str(p["person_id"]) === leoId).length;

        // Carla is billed Leo's term fee, for his place in the class, and the school pauses access while it is overdue.
        const invoice = await finance.create("fee_invoices", { title: "Teen B1 · Term 1 fee", buyer_id: carlaId, student_id: leoId, class_id: place["class_id"], place_id: place["id"] });
        await finance.create("fee_invoice_lines", { document_id: invoice["id"], position: 1, description: "Teen B1 · Term 1 fee", qty: 1, rate: 360 });
        await finance.update("fee_invoices", invoice["id"] as string, { status: "sent" });
        const sent = (await loadFees(finance))!.invoices.find((i) => i.key === str(invoice["id"]))!;
        await pauseFees(finance, [sent.key!], true);
        // Not yet past its due day: Leo's class stays open.
        expect(await seen()).toBe(open);
        const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
        await finance.update("fee_invoices", invoice["id"] as string, { due_on: yesterday });
        expect(str((await owner.rows("class_members")).find((m) => m["id"] === place["id"])!["fee_due_on"]).slice(0, 10)).toBe(yesterday);
        expect(await seen()).toBe(0);
        expect((await owner.rows("progress")).filter((p) => str(p["person_id"]) === leoId).length).toBe(progress);
        // O8's fees outstanding counts it.
        expect(outstanding((await loadFees(finance))!.invoices, null).invoices.some((i) => i.key === str(invoice["id"]))).toBe(true);

        // Carla reads it on G1 and on her money page: paused, past its day. Leo, who is not billed, has no invoice.
        const carla = await as("Carla Santos");
        const ward = (await carla.port.wards()).find((w) => w.name === "Leo Santos")!;
        const onG1 = (await carla.port.ward(ward.id)).invoices.find((i) => i.no === sent.no)!;
        expect([onG1.pauses, onG1.due, onG1.state]).toEqual([true, yesterday, "due"]);
        expect((await carla.port.invoices()).map((i) => i.no)).toContain(sent.no);
        expect((await leo.port.invoices()).map((i) => i.no)).not.toContain(sent.no);

        // Paid by bank transfer: the place opens again at once.
        await filePayment(finance, sent.key!, sent.amount, "bank", finance.today());
        expect(await seen()).toBe(open);
        expect((await carla.port.invoices()).find((i) => i.no === sent.no)).toMatchObject({ state: "paid", pauses: false });
      }, 300_000);

      it("the money page reads only the person's own invoices and credit notes; another person reads none of them", async () => {
        const owner = await at.port("owner");
        const finance = await at.port("finance");
        const all = await owner.rows("people");
        const idOf = (name: string) => str(all.find((p) => p["name"] === name)!["id"]);
        const invoice = await finance.create("fee_invoices", { title: "B1 Evenings · Term 1 fee", buyer_id: idOf("Aylin Demir"), student_id: idOf("Aylin Demir") });
        await finance.create("fee_invoice_lines", { document_id: invoice["id"], position: 1, description: "B1 Evenings · Term 1 fee", qty: 1, rate: 200 });
        await finance.update("fee_invoices", invoice["id"] as string, { status: "sent" });
        const draft = await finance.create("fee_invoices", { title: "Not sent", buyer_id: idOf("Aylin Demir") });
        const no = str((await finance.rows("fee_invoices")).find((i) => i["id"] === invoice["id"])!["number"]);
        await filePayment(finance, str(invoice["id"]), 200, "cash", finance.today());
        const payment = (await finance.rows("fee_invoice_payments")).find((p) => p["document_id"] === invoice["id"])!;
        await finance.create("fee_credit_notes", { document_id: invoice["id"], amount: 50, reason: "Two classes cancelled", payment_id: payment["id"] });

        const aylin = await as("Aylin Demir");
        const mine = await aylin.port.invoices();
        const it = mine.find((i) => i.no === no)!;
        expect([it.what, cents(it.amount), it.state]).toEqual(["B1 Evenings · Term 1 fee", 20000, "paid"]);
        expect(it.credits?.map((c) => [cents(c.amount), c.why])).toEqual([[5000, "Two classes cancelled"]]);
        expect(mine.some((i) => i.what === "Not sent")).toBe(false);
        // Another learner, and a guardian of somebody else, read none of hers.
        for (const name of ["Rita Costa", "Carla Santos"]) {
          const other = await as(name);
          expect((await other.port.invoices()).map((i) => i.no)).not.toContain(no);
          const refs = (await other.client.config()).refs;
          const ref = refFor(refs, "fee_credit_notes", "read");
          if (ref !== null) expect((await other.client.list<Row>(ref, { limit: 100 })).data.some((c) => str(c["document_id"]) === str(invoice["id"]))).toBe(false);
        }
        void draft;
      }, 240_000);

      it("with e-invoices on, an invoice that lacks something the law asks for is said so and not sent; filled in, it goes", async () => {
        const finance = await at.port("finance");
        const from = finance.today();
        const saved = await at.callers.owner.put("/api/v1/add-ons/invoices/settings", {
          values: { business_name: "Tessera Languages", business_lines: ["Hafenstraße 12", "20457 Hamburg"], vat_id: "DE123456788", iban: "DE89 3704 0044 0532 0130 00", seller_street: "Hafenstraße 12", seller_postcode: "20457", seller_city: "Hamburg", seller_country: "DE", einvoices_from: from },
        });
        expect(saved.status, JSON.stringify(saved.body).slice(0, 800)).toBe(200);
        const buyer = (await finance.rows("people")).find((p) => p["name"] === "Rita Costa")!;
        const drafted = async () => {
          const { id: key } = await finance.create("fee_invoices", { title: "Term 1 fee", buyer_id: buyer["id"], tax_rate: 19 });
          await finance.create("fee_invoice_lines", { document_id: key, position: 1, description: "Teen B1 · Term 1 fee", qty: 1, unit: "piece", rate: 300 });
          return key;
        };
        // Somebody who buys for themselves gets no e-invoice, so nothing of one is asked for.
        const own = str(await drafted());
        const theirs = (await loadFees(finance))!.drafts.find((d) => d.key === own)!;
        await saveBilling(finance, theirs, theirs.billing, { order: "", from: "", to: "" });
        expect((await finance.invoiceCheck(own)).reasons).toEqual([]);
        await finance.update("people", buyer["id"] as number, { bill_private: false });
        const id = await drafted();
        const draft = (await loadFees(finance))!.drafts.find((d) => d.key === str(id))!;
        const { reasons: lacks } = await finance.invoiceCheck(draft.key);
        expect(lacks.length).toBeGreaterThan(0);
        for (const r of lacks) expect(r.text["de-DE"], r.code).toBeTruthy();
        const row = async () => (await finance.rows("fee_invoices")).find((i) => str(i["id"]) === str(id))!;
        const numbered = (await row())["number"];
        await expect(finance.update("fee_invoices", draft.key, { status: "sent" })).rejects.toThrow(/missing/);
        expect([(await row())["status"], (await row())["number"]]).toEqual(["draft", numbered]);
        const billing = { ...draft.billing, business: true, company: "Costa Handel GmbH", street: "Mühlenweg 3", postcode: "20095", city: "Hamburg", country: "DE", taxId: "", reference: "" };
        const about = { order: "", from: "2026-09-14", to: "2026-12-18" };
        // A name the PDF has no letters for holds nothing back: it is said, with what the PDF would read.
        await saveBilling(finance, draft, { ...billing, company: "上海语言学校" }, about);
        const seen = await finance.invoiceCheck(draft.key);
        expect([seen.reasons, seen.hints.map((r) => r.code)]).toEqual([[], ["customer-name-letters"]]);
        expect(seen.hints[0]!.text["de-DE"]).toContain("???");
        await saveBilling(finance, draft, billing, about);
        expect((await finance.invoiceCheck(draft.key)).reasons.map((r) => r.code)).toEqual([]);
        await sendDraft(finance, draft, billing, about);
        expect((await row())["status"]).toBe("sent");
        // Taken back whole, it has a paper of its own that names it and its buyer.
        await finance.update("fee_invoices", draft.key, { status: "void", void_reason: "Written twice" });
        const drawn = await until(async () => {
          const reply = await at.callers.finance.post<{ printUrl: string }>("/api/v1/apps/learning-platform/documents/render", { kind: "credit-note", ref: "fee_invoices", pk: { id: Number(id) }, locale: "en-US" });
          return reply.status === 200 ? reply.body : undefined;
        }, "the cancellation to be drawn", 60_000);
        const paper = await (await at.callers.finance.fetcher()(`${at.server.base}${drawn.printUrl}`)).text();
        for (const said of [str((await row())["number"]), "Costa Handel GmbH", "Mühlenweg 3", "357.00"]) expect(paper, said).toContain(said);
      }, 240_000);
    });
  });
});
