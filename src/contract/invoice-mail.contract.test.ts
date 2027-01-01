/**
 * AN INVOICE'S MAIL AFTER AN UPDATE, ON EVERY ENGINE. Until 0.2.5 the app did not say whom an invoice bills, so Invoices
 * drew none and the mail that carries it failed. A school on that release updates to this build: the next invoice goes
 * out with its mail, and the one sent before it opens too.
 *
 * Runs where `contract.test.ts` runs, with the Invoices add-on built (`INVOICES_ADD_ON`); four ports from
 * `INVOICE_MAIL_PORT_BASE` (5581).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { INVOICES_ADD_ON, invoicesMissing, packAddOn } from "../testing/addOns.ts";
import { invoicePaper, myInvoices } from "../data/publicFees.ts";
import { publicSource } from "../data/publicSource.ts";
import type { Billing } from "../lib/billing.ts";
import { loadFees, saveBilling, sendAgain, sendInvoice as sendDraft } from "../staff/fees.ts";
import { appBundle, ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { mailed, opensOnlyFor, sendInvoice, type SentInvoice } from "../testing/invoiceMail.ts";
import { openSchool, reachable, signIn } from "../testing/learners.ts";
import { releasedApp } from "../testing/released.ts";
import { ADMIN, installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing() ?? invoicesMissing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1" && missing() !== null) throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["INVOICE_MAIL_PORT_BASE"] ?? 5581);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const FROM = "0.2.5";

describe.skipIf(why !== null)(`an invoice's mail after an update on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let before: SentInvoice;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_invmail_${engine}${SUFFIX}`, { addOns: [packAddOn(INVOICES_ADD_ON)], app: await releasedApp(FROM) });
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it(`on ${FROM} the mail fails: nothing says whom the invoice bills`, async () => {
        await openSchool(at);
        await reachable(at, "Aylin Demir");
        before = await sendInvoice(at, "Aylin Demir");
        expect(before.mail["status"], JSON.stringify(before.mail).slice(0, 800)).toBe("failed");
      }, 240_000);

      it("updated, the next invoice goes out with its mail, and the one before opens for the one it bills", async () => {
        const fees = async () => {
          const owner = await at.port("owner");
          const all: Record<string, unknown>[][] = [];
          for (const table of ["fee_invoices", "fee_invoice_lines", "fee_invoice_payments", "fee_credit_notes"] as const) all.push(await owner.rows(table));
          return all;
        };
        const was = await fees();
        expect(was[0]!.length).toBeGreaterThan(1);
        const next = appBundle();
        expect([200, 201]).toContain((await at.owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(next.integrity)}`, next.buffer)).status);
        const plan = ok(await at.owner.post<{ plan: { installable: boolean; problems: unknown[] } }>("/api/v1/apps/plan", { key: next.key, version: next.version, connectionId: at.connectionId })).plan;
        expect([plan.installable, plan.problems], JSON.stringify(plan).slice(0, 2_000)).toEqual([true, []]);
        const updated = await at.owner.post<{ from: string; to: string }>(`/api/v1/apps/${next.key}/update?connectionId=${encodeURIComponent(at.connectionId)}`, { publicWider: true, publicAccess: true });
        expect([updated.status, updated.body.from, updated.body.to], JSON.stringify(updated.body).slice(0, 2_000)).toEqual([200, FROM, next.version]);
        await at.owner.signIn(ADMIN.email, ADMIN.password);
        // What was billed, paid and credited before says after the update what it said.
        const now = await fees();
        was.forEach((rows, table) => {
          expect(now[table]!.length).toBe(rows.length);
          for (const row of rows) {
            const same = now[table]!.find((r) => String(r["id"]) === String(row["id"]))!;
            for (const [column, value] of Object.entries(row)) {
              if (column === "updated_at") continue;
              expect(typeof value === "number" || column === "rate" ? Number(same[column]) : same[column], `${String(table)} ${String(row["id"])} ${column}`).toEqual(column === "rate" ? Number(value) : value);
            }
          }
        });
        const school = await openSchool(at);
        const billed = await signIn(at, school, await reachable(at, "Aylin Demir"));
        const other = await signIn(at, school, await reachable(at, "Rita Costa"));
        const after = await sendInvoice(at, "Aylin Demir");
        expect(after.mail["status"], JSON.stringify(after.mail).slice(0, 800)).toBe("sent");
        await opensOnlyFor(at, after, billed, other);
        await opensOnlyFor(at, before, billed, other);
        // The account's own way: the invoice as the page lists it, its file fetched with the person's session.
        const listed = (await myInvoices(billed.client)).find((i) => i.no === before.no)!;
        const paper = await invoicePaper(billed.client, billed.raw, listed, "en-US");
        expect([paper.drawn, paper.name.endsWith(".pdf")], paper.name).toEqual([true, true]);
        await expect(invoicePaper(other.client, other.raw, listed, "en-US")).rejects.toThrow();
        // A credit note on the invoice sent before the update prints too, for the same person alone.
        const finance = await at.port("finance");
        const payment = await finance.create("fee_invoice_payments", { document_id: before.id, amount: 30, method: "bank-transfer", paid_on: "2026-10-20" });
        await finance.create("fee_credit_notes", { document_id: before.id, amount: 20, reason: "A session cancelled", payment_id: payment["id"] });
        const note = { ...(await myInvoices(billed.client)).find((i) => i.no === before.no)!.credits![0]!, credit: true as const };
        const paid = await invoicePaper(billed.client, billed.raw, note, "en-US");
        expect([paid.drawn, paid.name.endsWith(".pdf")], paid.name).toEqual([true, true]);
        await expect(invoicePaper(other.client, other.raw, note, "en-US")).rejects.toThrow();
      }, 300_000);

      it("finance sends the failed one again, to the address as it is now, and no other role or message is changed", async () => {
        const finance = await at.port("finance");
        const owner = await at.port("owner");
        const now = "aylin.new@tessera-learners.dev";
        await owner.update("people", before.buyer["id"], { email: now });
        const failed = (await loadFees(finance))!.failed.find((m) => m.invoice === before.no)!;
        expect([failed.now, failed.reminder, failed.paid, (failed.why ?? "").length > 0]).toEqual([now, false, false, true]);
        const office = await at.port("office");
        await expect(office.update("outbox", failed.id, { status: "queued" })).rejects.toMatchObject({ status: 403 });
        await expect(finance.update("outbox", failed.id, { kind: "enrolled" })).rejects.toMatchObject({ status: 403 });
        // Nobody types where an invoice goes: only Adminium writes the address, and it is the buyer's own.
        await expect(finance.update("outbox", failed.id, { status: "queued", to_address: "elsewhere@example.com" })).rejects.toMatchObject({ status: 403 });
        await sendAgain(finance, failed);
        const mails = async () => (await owner.rows("outbox")).filter((m) => m["kind"] === "invoice-sent" && String(m["invoice_id"]) === String(before.id));
        const gone = await until(async () => (await mails()).find((m) => String(m["id"]) !== failed.id && !["queued", "held"].includes(String(m["status"]))), "the invoice's mail to go again", 180_000);
        expect([gone["status"], gone["to_address"]], JSON.stringify(gone)).toEqual(["sent", now]);
        expect((await mails()).map((m) => m["status"]).sort()).toEqual(["failed", "sent"]);
        await until(async () => ((await mailed(at, now, before.no)) ? true : undefined), "the invoice in the new mailbox", 60_000);
        // It went: the failed one is no longer listed.
        expect((await loadFees(finance))!.failed.filter((m) => m.invoice === before.no)).toEqual([]);
        // A message that is no invoice's stays the owner's.
        const other = await owner.create("outbox", { kind: "enrolled", status: "held", to_address: now });
        await expect(finance.update("outbox", other["id"], { status: "skipped" })).rejects.toMatchObject({ status: 403 });
        // A reminder that waits is finance's to skip.
        const waiting = (await finance.rows("outbox", { column: "status", is: "held" })).find((m) => m["kind"] === "invoice-rung-1" && String(m["invoice_id"]) === String(before.id))!;
        await finance.update("outbox", waiting["id"], { status: "skipped" });
        expect((await owner.rows("outbox")).find((m) => m["id"] === waiting["id"])!["status"]).toBe("skipped");
      }, 300_000);

      it("an invoice is made out to the company its buyer names, and keeps that name when they name another", async () => {
        const finance = await at.port("finance");
        const owner = await at.port("owner");
        const school = await openSchool(at);
        const rita = await signIn(at, school, await reachable(at, "Rita Costa"));
        const person = async () => (await owner.rows("people")).find((p) => p["name"] === "Rita Costa")!;
        // Every person was given their name on an invoice by the update.
        expect((await person())["billed_name"]).toBe("Rita Costa");
        // The payer types it in their account: their own row only.
        const mine = publicSource(rita.client, rita.raw);
        const typed: Billing = { business: true, company: "Costa Lda", street: "Rua Um 1", postcode: "1000-001", city: "Lisboa", country: "PT", taxId: "PT000000000", reference: "R-7" };
        expect(await mine.billing()).toMatchObject({ business: false, company: "" });
        await mine.saveBilling(typed);
        expect(await mine.billing()).toEqual(typed);
        expect(await person()).toMatchObject({ bill_company: "Costa Lda", billed_name: "Costa Lda", bill_country: "PT" });
        expect((await owner.rows("people")).filter((p) => p["bill_company"] !== null)).toHaveLength(1);
        // The other two things a person writes on their own row go the same way.
        await mine.saveDetails("Rita Costa", "de-DE");
        await mine.confirmAge("adult");
        expect(await person()).toMatchObject({ language: "de-DE", age_confirmed: expect.toSatisfy((x) => x === true || x === 1) });
        // A teacher reads none of it, finance changes nothing else of the person.
        const teacher = await at.port("teacher");
        for (const p of await teacher.rows("people")) for (const c of Object.keys(p)) expect(c).not.toMatch(/^bill/);
        await expect(finance.update("people", (await person())["id"], { name: "Somebody" })).rejects.toMatchObject({ status: 403 });

        const { id } = await finance.create("fee_invoices", { title: "For the company", buyer_id: (await person())["id"] });
        await finance.create("fee_invoice_lines", { document_id: id, position: 1, description: "Printed line", qty: 1, rate: 75 });
        // Finance corrects the line's price while it is a draft.
        const line = (await finance.rows("fee_invoice_lines")).find((l) => String(l["document_id"]) === String(id))!;
        await finance.update("fee_invoice_lines", line["id"], { rate: 80 });
        await finance.update("fee_invoice_lines", line["id"], { rate: 75 });
        const draft = (await loadFees(finance))!.drafts.find((d) => d.key === String(id))!;
        expect(draft).toMatchObject({ to: "Rita Costa", amount: 75, lines: 1, billing: typed });
        // The company's name is typed anew in the send dialog: the draft was written with the one before.
        draft.billing = { ...draft.billing, company: "Costa e Filhos Lda" };
        const about = { order: "PO-7", from: "2026-09-14", to: "2026-12-18" };
        await saveBilling(finance, draft, draft.billing, about);
        expect(await finance.invoiceCheck(draft.key)).toEqual({ reasons: [], hints: [] });
        await sendDraft(finance, draft, draft.billing, about);
        const says = async () => {
          const url = (await finance.invoicePaper(String(id), "en-US"))!;
          return (await at.callers.finance.fetcher()(`${at.server.base}${url}`)).text();
        };
        expect(await says()).toContain("Costa e Filhos Lda");
        await mine.saveBilling({ ...typed, company: "Another Lda" });
        const later = await says();
        for (const said of ["Costa e Filhos Lda", "Rua Um 1", "1000-001", "Lisboa", "PT000000000", "PO-7"]) expect(later, said).toContain(said);
        expect(later).not.toContain("Another Lda");
        const kept = { status: "sent", billed_to: "Costa e Filhos Lda", buyer_tax_id: "PT000000000", buyer_street: "Rua Um 1", buyer_postcode: "1000-001", buyer_city: "Lisboa", buyer_country: "PT", buyer_private: false, buyer_reference: "R-7", order_number: "PO-7", service_from: "2026-09-14", service_to: "2026-12-18" };
        const sent = async () => (await finance.rows("fee_invoices")).find((i) => String(i["id"]) === String(id));
        expect(await sent()).toMatchObject(kept);
        const office = await at.port("office");
        expect((await office.rows("fee_invoices")).find((i) => String(i["id"]) === String(id))).toMatchObject({ billed_to: null, buyer_street: null });
        // Sent, it is locked: nobody writes another buyer on it.
        await finance.update("fee_invoices", String(id), { buyer_city: "Porto" }).catch(() => undefined);
        expect(await sent()).toMatchObject(kept);
        // A draft moved to somebody else still holds the first one's address: it is refused as it is sent, on its record too.
        const aylin = (await owner.rows("people")).find((p) => p["name"] === "Aylin Demir")!;
        const drafted = async (title: string) => {
          const { id: made } = await finance.create("fee_invoices", { title, buyer_id: (await person())["id"], buyer_street: "Rua Um 1", buyer_tax_id: "PT000000000" });
          await finance.create("fee_invoice_lines", { document_id: made, position: 1, description: "Printed line", qty: 1, rate: 75 });
          return String(made);
        };
        const rowOf = async (key: string) => (await finance.rows("fee_invoices")).find((i) => String(i["id"]) === key)!;
        const press = (key: string) => finance.update("fee_invoices", key, { status: "sent" });
        const moving = await drafted("For somebody else");
        // MySQL keeps its moments to the nearest second: nobody writes, moves and sends a draft within one.
        const aSecond = () => new Promise((resolve) => setTimeout(resolve, 1_100));
        await aSecond();
        await finance.update("fee_invoices", moving, { buyer_id: aylin["id"] });
        const refused = (await press(moving).then(() => undefined, (e: unknown) => e)) as { status?: number; details?: { fields?: Record<string, { code: string; words?: Record<string, string> }> } } | undefined;
        expect(refused?.status).toBe(422);
        const said = refused?.details?.fields?.["anothers_details"];
        expect([said?.code, said?.words?.["de-DE"]], JSON.stringify(refused?.details)).toEqual(["refused-range", expect.stringContaining("Gebühren")]);
        expect(await rowOf(moving)).toMatchObject({ status: "draft", billed_to: "Aylin Demir" });
        // Fees writes its buyer's own details on it, or none, and it goes.
        await aSecond();
        const window = (await loadFees(finance))!.drafts.find((d) => d.key === moving)!;
        await sendDraft(finance, window, window.billing);
        expect(await rowOf(moving)).toMatchObject({ status: "sent", billed_to: "Aylin Demir", buyer_street: null, buyer_tax_id: null });
        // One whose details were written after the buyer was changed goes from its record, and so does one never moved.
        const again = await drafted("Typed again");
        await finance.update("fee_invoices", again, { buyer_id: aylin["id"] });
        await finance.update("fee_invoices", again, { buyer_street: "Kanalstraße 8", buyer_tax_id: null });
        await press(again);
        const never = await drafted("Never moved");
        await press(never);
        for (const key of [again, never]) expect((await rowOf(key))["status"]).toBe("sent");
        // Taken back, a sent one is owed no more: its payer reads that it is void.
        const { id: wrong } = await finance.create("fee_invoices", { title: "By mistake", buyer_id: (await person())["id"] });
        await finance.create("fee_invoice_lines", { document_id: wrong, position: 1, description: "Printed line", qty: 1, rate: 75 });
        await finance.update("fee_invoices", String(wrong), { status: "sent" });
        await finance.update("fee_invoices", String(wrong), { status: "void", void_reason: "Billed twice" });
        const no = String((await finance.rows("fee_invoices")).find((i) => String(i["id"]) === String(wrong))!["number"]);
        expect((await myInvoices(rita.client)).find((i) => i.no === no)).toMatchObject({ state: "void" });
        // A credit note names the buyer its invoice names.
        const payment = await finance.create("fee_invoice_payments", { document_id: id, amount: 75, method: "bank-transfer", paid_on: "2026-10-20" });
        const { id: note } = await finance.create("fee_credit_notes", { document_id: id, amount: 25, reason: "A session cancelled", payment_id: payment["id"] });
        const credit = await (await at.callers.finance.fetcher()(`${at.server.base}${(await finance.invoicePaper(String(note), "en-US", true))!}`)).text();
        expect(credit).toContain("Costa e Filhos Lda");
        expect(credit).not.toContain("Another Lda");
      }, 300_000);

      it("no mail about money goes to somebody under age: not the invoice, no reminder, no receipt", async () => {
        const finance = await at.port("finance");
        const owner = await at.port("owner");
        const child = (await owner.rows("people")).find((p) => p["minor"] === true && p["email"] !== null)!;
        const bill = async (buyer: unknown) => {
          const { id } = await finance.create("fee_invoices", { title: "Exam fee", buyer_id: buyer, student_id: child["id"] });
          await finance.create("fee_invoice_lines", { document_id: id, position: 1, description: "Exam", qty: 1, rate: 40 });
          await finance.update("fee_invoices", String(id), { status: "sent" });
          await finance.create("fee_invoice_payments", { document_id: id, amount: 10, method: "cash", paid_on: "2026-10-20" });
          return String(id);
        };
        const theirs = await bill(child["id"]);
        // The same invoice to a grown-up has all five: once theirs are written, the child's would be too.
        const grown = await bill((await owner.rows("people")).find((p) => p["name"] === "Aylin Demir")!["id"]);
        const about = async (id: string) => (await owner.rows("outbox")).filter((m) => String(m["invoice_id"]) === id).map((m) => String(m["kind"])).sort();
        await until(async () => ((await about(grown)).length >= 4 ? true : undefined), "the grown-up's mails", 60_000);
        expect(await about(theirs)).toEqual([]);
        const receipts = (await owner.rows("outbox")).filter((m) => m["kind"] === "payment-receipt" && String(m["person_id"]) === String(child["id"]));
        expect(receipts).toEqual([]);
      }, 300_000);
    });
  });
});
