/**
 * O5 Fees on the sample (the Invoices add-on's invoices as the comps draw them): Teen B1's term, an outside payment
 * recorded, the pause switch, the credit note and the B2B card. On live, the Fees part's tables on the Invoices shape
 * (CR-INV-1/2): `fees.contract.test.ts` proves them on a built Adminium.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { billInstead, loadFees, moved, oneAtATime, pressSend, saveBilling, sendAgain, sendInvoice, stuck } from "../../staff/fees.ts";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import { liveFees } from "../../dev/liveFees.ts";
import Fees, { feeGroups, recordPayment, SendDialog, totals } from "./Fees.tsx";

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
    expect(fees.creditNotes).toEqual([{ key: "9", no: "CN-0001", invoice: "INV-0002", amount: 20, date: "2026-10-02", why: "A session cancelled", currency: null }]);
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
  it("lists the invoices' e-mails that failed, no reminder of a paid one, and sends one again: to a moved address only Adminium writes it", async () => {
    const { port, made, tables } = liveFees();
    const { failed } = (await loadFees(port))!;
    expect(failed.map((m) => [m.id, m.invoice, m.reminder, m.paid, moved(m)])).toEqual([
      ["21", "INV-0001", false, false, true],
      ["23", "INV-0002", false, true, false],
      ["25", "INV-0001", true, false, true],
    ]);
    await sendAgain(port, failed[0]!);
    await sendAgain(port, failed[1]!);
    // The first person's address moved: the invoice asks for its e-mail anew, and no address is ever sent along.
    expect(made).toEqual([
      ["fee_invoices/1", { mail_again_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) }],
      ["outbox/23", { status: "queued" }],
    ]);
    expect(failed.map(stuck)).toEqual([false, false, true]);
    // Written anew, the invoice has a later e-mail: the failed one is off the list. A reminder that failed stays on it.
    tables["outbox"]!.push({ id: 30, kind: "invoice-sent", status: "queued", invoice_id: 1, person_id: 8, to_address: "ana@example.com" });
    expect((await loadFees(port))!.failed.map((m) => m.id)).toEqual(["23", "25"]);
  });
  it("offers no e-mail again that went to somebody under age", async () => {
    const { port, tables } = liveFees();
    tables["people"]!.find((p) => p["id"] === 7)!["minor"] = true;
    const { failed } = (await loadFees(port))!;
    expect(failed.map((m) => [m.id, m.minor, stuck(m)])).toEqual([["21", false, false], ["23", true, true], ["25", false, true]]);
  });
});

describe("O5 sends a draft with whom it is made out to", () => {
  it("lists a draft with the company typed at the seat purchase, where the person's record names none", async () => {
    const [draft, ...others] = (await loadFees(liveFees().port))!.drafts;
    expect(others.map((d) => d.key)).toEqual(["4"]);
    expect(draft).toMatchObject({ key: "3", to: "Duarte Sousa", what: "Term 2 fee", amount: 50, lines: 1, billing: { business: true, company: "Harbour GmbH", taxId: "DE000000000", country: "DE" } });
  });
  it("never gives the company the private address of who ordered, nor the person the company", async () => {
    const { port, made, tables } = liveFees();
    Object.assign(tables["people"]!.find((p) => p["id"] === 7)!, { bill_private: true, bill_street: "Home 3", bill_postcode: "1000", bill_city: "Lisbon", bill_country: "PT" });
    const draft = (await loadFees(port))!.drafts[0]!;
    expect(draft.billing).toEqual({ business: true, company: "Harbour GmbH", street: "", postcode: "", city: "", country: "DE", taxId: "DE000000000", reference: "" });
    await saveBilling(port, draft, { ...draft.billing, street: "Kai 1", city: "Hamburg" });
    expect(made.map(([where]) => where)).toEqual(["fee_invoices/3"]);
    // Opened again, the window shows what was typed for the company: it is on the invoice.
    Object.assign(tables["fee_invoices"]!.find((i) => i["id"] === 3)!, made[0]![1]);
    expect((await loadFees(port))!.drafts[0]!.billing).toMatchObject({ business: true, company: "Harbour GmbH", street: "Kai 1", city: "Hamburg", country: "DE" });
    // A child's next fee bills the person, not the company.
    delete tables["seats"]![0]!["invoice_id"];
    expect((await loadFees(port))!.drafts[0]!.billing).toMatchObject({ business: false, company: "", street: "Home 3", country: "PT" });
  });
  it("lists a receipt that failed as one: a receipt names its payment, never the invoice", async () => {
    const { port, tables } = liveFees();
    const payment = tables["fee_invoice_payments"]![0]!;
    tables["outbox"] = [{ id: 41, kind: "payment-receipt", status: "failed", payment_id: payment["id"], person_id: 7, to_address: "d@example.com" }, { id: 42, kind: "payment-receipt", status: "failed", payment_id: 999, person_id: 7, to_address: "d@example.com" }];
    expect((await loadFees(port))!.failed.map((m) => [m.id, m.invoiceId, m.receipt, m.reminder, m.carries])).toEqual([["41", String(payment["document_id"]), true, false, false]]);
  });
  it("moved to another buyer, it names the company the seats were bought for, never the new person", async () => {
    const { port, tables } = liveFees();
    Object.assign(tables["people"]!.find((p) => p["id"] === 7)!, { bill_private: true });
    const invoice = tables["fee_invoices"]!.find((i) => i["id"] === 3)!;
    const details = { buyer_private: false, buyer_street: "Kai 9", buyer_city: "Bremen", buyer_country: "DE", buyer_tax_id: "DE1" };
    // Adminium wrote the new buyer's name on it; the rest is still the former one's.
    Object.assign(invoice, details, { billed_to: "Duarte Sousa" });
    expect((await loadFees(port))!.drafts[0]!.billing).toMatchObject({ company: "Harbour GmbH", street: "", city: "" });
    Object.assign(invoice, { billed_to: "Nordkai GmbH", details_at: "2026-10-01T08:00:00Z", buyer_at: "2026-10-02T08:00:00Z" });
    expect((await loadFees(port))!.drafts[0]!.billing).toMatchObject({ company: "Harbour GmbH", street: "" });
    Object.assign(invoice, { details_at: "2026-10-02T08:00:00Z" });
    expect((await loadFees(port))!.drafts[0]!.billing).toMatchObject({ company: "Nordkai GmbH", street: "Kai 9" });
  });
  it("keeps the details on the person and on the invoice, and sends them in the save that locks it", async () => {
    const { port, made, tables } = liveFees();
    tables["seats"] = [];
    const draft = (await loadFees(port))!.drafts[0]!;
    const billing = { business: true, company: "Harbour GmbH", taxId: "DE000000000", country: "DE", reference: "", street: " Kai 1 ", postcode: "20457", city: "Hamburg" };
    const about = { order: " PO-7 ", from: "2026-09-14", to: "" };
    await saveBilling(port, draft, billing, about);
    await sendInvoice(port, draft, billing, about);
    const said = { billed_to: "Harbour GmbH", buyer_tax_id: "DE000000000", buyer_street: "Kai 1", buyer_postcode: "20457", buyer_city: "Hamburg", buyer_country: "DE", buyer_private: false, buyer_reference: null, order_number: "PO-7", service_from: "2026-09-14", service_to: null, currency: "EUR", details_said_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) as unknown };
    expect(made[0]).toEqual(["people/7", { bill_private: false, bill_company: "Harbour GmbH", bill_street: "Kai 1", bill_postcode: "20457", bill_city: "Hamburg", bill_country: "DE", bill_tax_id: "DE000000000", bill_reference: null }]);
    expect(made[1]).toEqual(["fee_invoices/3", said]);
    expect(made[2]).toEqual(["fee_invoices/3", { ...said, status: "sent" }]);
  });
  it("leaves an invoice in the currency it names, and gives one that names none the school's", async () => {
    const { port, made, tables } = liveFees();
    const school = { ...port, currency: () => "GBP" };
    const first = (await loadFees(school))!.drafts[0]!;
    await sendInvoice(school, first, first.billing);
    expect(made.at(-1)![1]).toMatchObject({ currency: "GBP", status: "sent" });
    tables["fee_invoices"]!.find((i) => i["id"] === 3)!["currency"] = "CHF";
    const named = (await loadFees(school))!.drafts[0]!;
    await sendInvoice(school, named, named.billing);
    expect([named.currency, "currency" in made.at(-1)![1]]).toEqual(["CHF", false]);
  });
  it("names the person, and nothing of a business, where they buy privately", async () => {
    const { port, made } = liveFees();
    const draft = (await loadFees(port))!.drafts[0]!;
    await sendInvoice(port, draft, { ...draft.billing, business: false });
    expect(made).toHaveLength(1);
    expect(made[0]![1]).toMatchObject({ billed_to: "Duarte Sousa", buyer_tax_id: null, buyer_private: true, buyer_country: "DE", status: "sent" });
  });
});

describe("O5's press of Send", () => {
  const nothing = { hints: [], minor: false };
  const word = (code: string) => ({ code, about: "invoice" as const, text: { "en-US": code } });
  const draftOf = async (port: ReturnType<typeof liveFees>["port"], key: string) => (await loadFees(port))!.drafts.find((d) => d.key === key)!;

  it("stops on what is missing, every time, and the invoice stays a draft", async () => {
    const { port, made, check } = liveFees();
    const draft = await draftOf(port, "3");
    check.reasons.push(word("buyer-address"));
    for (const told of [nothing, { hints: [], minor: true }]) {
      expect(await pressSend(port, draft, draft.billing, draft.about, told)).toEqual({ sent: false, lacks: [word("buyer-address")], hints: [], minor: false });
    }
    expect(made.some(([, row]) => row["status"] === "sent")).toBe(false);
    check.reasons.length = 0;
    expect(await pressSend(port, draft, draft.billing, draft.about, nothing)).toEqual({ sent: true });
    expect(made.at(-1)).toMatchObject(["fee_invoices/3", { status: "sent" }]);
  });
  it("shows a hint first, and sends on the next press; a new hint is shown first again", async () => {
    const { port, made, check } = liveFees();
    const draft = await draftOf(port, "3");
    check.hints.push(word("reference"));
    const first = await pressSend(port, draft, draft.billing, draft.about, nothing);
    expect(first).toEqual({ sent: false, lacks: [], hints: [word("reference")], minor: false });
    check.hints.push(word("glyphs"));
    expect(await pressSend(port, draft, draft.billing, draft.about, { hints: [word("reference")], minor: false })).toMatchObject({ sent: false });
    expect(made.some(([, row]) => row["status"] === "sent")).toBe(false);
    expect(await pressSend(port, draft, draft.billing, draft.about, { hints: [word("reference"), word("glyphs")], minor: false })).toEqual({ sent: true });
  });
  it("pressed twice at once, it sends once", async () => {
    const { port, made } = liveFees();
    const draft = await draftOf(port, "3");
    const alone = oneAtATime();
    const press = () => alone(async () => void (await pressSend(port, draft, draft.billing, draft.about, nothing)));
    await Promise.all([press(), press()]);
    expect(made.filter(([, row]) => row["status"] === "sent")).toHaveLength(1);
    // A press that failed does not block the next one.
    await expect(alone(() => Promise.reject(new Error("no")))).rejects.toThrow("no");
    let ran = 0;
    await alone(async () => void (ran += 1));
    expect(ran).toBe(1);
  });
  it("writes and sends nothing where the draft was moved to another buyer, or sent, since the window opened", async () => {
    const { port, made, tables, check } = liveFees();
    const draft = await draftOf(port, "3");
    const row = tables["fee_invoices"]!.find((r) => r["id"] === 3)!;
    const changed = { sent: false, lacks: [], hints: [], minor: false, changed: true };
    row["buyer_id"] = 8;
    expect(await pressSend(port, draft, draft.billing, draft.about, nothing)).toEqual(changed);
    expect(made).toEqual([]);
    Object.assign(row, { buyer_id: 7, status: "sent" });
    expect(await pressSend(port, draft, draft.billing, draft.about, nothing)).toEqual(changed);
    expect(made).toEqual([]);
    // Moved while Adminium is asked what the invoice lacks.
    row["status"] = "draft";
    const asked = port.invoiceCheck;
    port.invoiceCheck = async (id) => {
      row["buyer_id"] = 8;
      return await asked(id);
    };
    expect(await pressSend(port, draft, draft.billing, draft.about, nothing)).toEqual(changed);
    expect(made.some(([, values]) => values["status"] === "sent")).toBe(false);
    expect(check.reasons).toEqual([]);
  });
  it("bills somebody under age only on a second press, and offers their parent first", async () => {
    const { port, made } = liveFees();
    const { drafts, adults } = (await loadFees(port))!;
    const draft = drafts.find((d) => d.key === "4")!;
    expect(draft).toMatchObject({ minor: true, to: "Leo Santos" });
    expect(await pressSend(port, draft, draft.billing, draft.about, nothing)).toEqual({ sent: false, lacks: [], hints: [], minor: true });
    expect(made).toEqual([]);
    expect(adults.map((a) => [a.name, a.guardianOf])).toEqual([["Ana Sousa", []], ["Duarte Sousa", []], ["Marta Santos", ["9"]]]);
    await billInstead(port, draft, "10");
    expect(made).toEqual([["fee_invoices/4", { buyer_id: 10 }]]);
    expect(await pressSend(port, draft, draft.billing, draft.about, { hints: [], minor: true })).toEqual({ sent: true });
    const out = renderToStaticMarkup(
      <I18nProvider>
        <SendDialog port={port} draft={draft} adults={adults} onClose={() => undefined} onDone={() => undefined} />
      </I18nProvider>,
    );
    expect(out).toContain("Leo Santos is under age.");
    expect(out).toMatch(/Parents and guardians.*Marta Santos.*Other adults.*Ana Sousa/);
    expect(out).toContain('<option value="10" selected="">Marta Santos</option>');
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
