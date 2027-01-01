/**
 * THE EARNINGS ADD-ON BESIDE THE APP, ON A BUILT ADMINIUM (plan 92, D48; O4, O6).
 *
 * Earnings keeps the ledger and the share rules; the app posts to it. Each case runs as the person who does it:
 *
 *   a sale        a course's payment posts its sale: the school's lines (sale, VAT) and Kofi's share by the rule
 *                 Earnings keeps on his course (50 % of the price less VAT and any service's fee);
 *   a refund      a refund given outside, recorded by finance through Payments (LA55), is a dated money event: Earnings
 *                 gives back on every line the payment made, the share included;
 *   own lines     Kofi, signed in as the instructor, reads his own payee, lines and statements, and nobody else's;
 *   finance       Beatriz in finance reads every payee's lines; a statement, a payout and a share rule are Earnings' own
 *                 role's to write ("Earnings · finance"): refused without it, recorded with it, and O6 shows the
 *                 buttons only then;
 *   the check     O6's monthly check holds the month's school's sale lines against its payments, as worked out from the
 *                 rows; a bundle's payment posts a sale of its offer, so both sides move together;
 *   a member      a pay-link membership started in a rehearsal, its month paid at the desk: nothing posted while the month
 *                 is open; at finance's close each course the member completed lessons in takes its slice by lessons
 *                 (a sale of the course, a line of the payment), a month with none a sale of its plan (LA56);
 *   the sample    added with Earnings' rows (Kofi and his rule), its payments post through Earnings' rules (LA58): each
 *                 its sale, Kofi's course his share, and O6's check ticks every month the demo took money in;
 *   an affiliate  reads their own lines from the school's pages, through their affiliate row (`publicReads`, LA54).
 *
 * Runs where `contract.test.ts` runs, with the Earnings add-on built (`testing/addOns.ts`, `EARNINGS_ADD_ON`); four
 * ports from `EARNINGS_PORT_BASE` (5211).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { issue, pay } from "../screens/staff/Earnings.tsx";
import { rulesInForce, setShare } from "../screens/staff/Instructors.tsx";
import { closeMonth, earningsTable, loadEarnings, monthEnd, monthOf, rightsOf, splitCents } from "../staff/earnings.ts";
import { zonedDay } from "../i18n/format.ts";
import type { Row, StaffPort } from "../staff/port.ts";
import type { Earnings } from "../staff/earnings.ts";
import { EARNINGS_ADD_ON, earningsMissing, packAddOn } from "../testing/addOns.ts";
import { openSchool, reachable, signIn, type Learner, type School } from "../testing/learners.ts";
import { ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { payOnDemo } from "../testing/pay.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing() ?? earningsMissing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1" && missing() !== null) throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["EARNINGS_PORT_BASE"] ?? 5211);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const cents = (v: unknown) => Math.round(Number(v) * 100);
const L = (table: string) => earningsTable(table);

describe.skipIf(why !== null)(`the Earnings add-on beside the app on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let owner: StaffPort;
      let kofi: Row;
      let other: Row;
      let kept: Row;
      let kofiBefore: Set<string>;
      /** André, signed in once for the withdrawal cases. */
      let andre: Learner | undefined;
      /** The payments this file made (the rest are the sample's). */
      const fileMade = new Set<string>();
      let courses: Row[];
      const linesOf = async (port: StaffPort, payment: Row) => (await port.rows(L("lines"))).filter((l) => str(l["source_row"]) === str(payment["id"]) && /payments$/.test(str(l["source_table"])));

      /** A purchase of the course's offer, paid outside Adminium (D4): €72.57 with 23 % VAT in it, no service's fee. */
      const sell = async (course: Row): Promise<Row> => {
        const offer = (await owner.rows("offers")).find((o) => str(o["course_id"]) === str(course["id"]))!;
        const buyer = (await owner.rows("people")).find((p) => p["minor"] !== true)!;
        const purchase = await owner.create("purchases", { buyer_id: buyer["id"], learner_id: buyer["id"], offer_id: offer["id"], kind: "recorded", price: 72.57, net: 59, vat: 13.57, vat_rate: 23, currency: "EUR" });
        expect(str(purchase["course_id"]), "the purchase carries the course its offer sells").toBe(str(course["id"]));
        const paid = await owner.create("payments", { purchase_id: purchase["id"], amount: 72.57, currency: "EUR", method: "bank", paid_at: new Date().toISOString() });
        fileMade.add(str(paid["id"]));
        return paid;
      };

      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_earnings_${engine}${SUFFIX}`, { addOns: [packAddOn(EARNINGS_ADD_ON)] });
        owner = await at.port("owner");
        expect(owner.addOns()).toContain("earnings");
        courses = await owner.rows("courses");
        // The sample brings Earnings' rows (LA58): Kofi as a payee and his rule, 50 % of his course less VAT and the fee.
        // Kofi is the instructor who signs in; his staff row links to that payee. A second payee is paid on another
        // course: nothing of theirs is Kofi's to read.
        const staff = await owner.rows("staff");
        const kofiStaff = staff.find((s) => s["name"] === "Kofi Mensah")!;
        kofi = (await owner.rows(L("payees"))).find((p) => p["name"] === "Kofi Mensah")!;
        expect(kofi, "the sample's payee").toBeDefined();
        const sampleRules = await owner.rows(L("rules"));
        expect(sampleRules.map((r) => [str(r["payee_id"]), r["kind"], Number(r["percent"]), r["base"]])).toEqual([[str(kofi["id"]), "sale", 50, "net-less-fee"]]);
        const kofiCourse = courses.find((c) => str(c["id"]) === str(sampleRules[0]!["applies_row"]))!;
        const otherCourse = courses.find((c) => c["id"] !== kofiCourse["id"] && (c["owner"] ?? "school") === "school")!;
        other = await owner.create(L("payees"), { name: "Marta Ferreira", kind: "instructor" });
        // The sample linked Kofi's staff row to his payee (its rows for Earnings bring `staff_payees`); he signs in.
        const link = (await owner.rows("staff_payees")).find((x) => str(x["staff_id"]) === str(kofiStaff["id"]));
        expect(str(link?.["payee_id"]), "the sample's link of Kofi to his payee").toBe(str(kofi["id"]));
        await owner.update("staff", kofiStaff["id"], { user_id: (await at.port("instructor")).me().id });
        await owner.create(L("rules"), { payee_id: other["id"], kind: "sale", applies_table: str(sampleRules[0]!["applies_table"]), applies_row: str(otherCourse["id"]), percent: 30, base: "net" });
        // What Kofi had from the sample before this file's sales: his own lines are measured past it.
        kofiBefore = new Set((await owner.rows(L("lines"))).filter((l) => str(l["payee_id"]) === str(kofi["id"])).map((l) => str(l["id"])));
        kept = await sell(kofiCourse);
        await sell(kofiCourse);
        await sell(otherCourse);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("the sample's payments post through Earnings' own rules: each its sale, Kofi's course his share, and every month checked (LA58)", async () => {
        const sample = (await owner.rows("payments")).filter((p) => p["voided"] !== true && !fileMade.has(str(p["id"])));
        expect(sample.length).toBeGreaterThan(0);
        const lines = await owner.rows(L("lines"));
        const of = (p: Row) => lines.filter((l) => str(l["source_row"]) === str(p["id"]) && /payments$/.test(str(l["source_table"])));
        for (const p of sample) {
          const sale = of(p).filter((l) => l["kind"] === "sale" && (l["payee_id"] === null || l["payee_id"] === undefined));
          expect(sale.map((l) => cents(l["amount"])), `the sample's payment ${str(p["ref"])}`).toEqual([cents(p["amount"])]);
        }
        const rule = (await owner.rows(L("rules"))).find((r) => str(r["payee_id"]) === str(kofi["id"]))!;
        const his = sample.filter((p) => str(p["course_id"]) === str(rule["applies_row"]));
        expect(his.length, "the sample sells Kofi's course").toBeGreaterThan(0);
        for (const p of his) expect(of(p).filter((l) => l["kind"] === "share").map((l) => str(l["payee_id"]))).toEqual([str(kofi["id"])]);
        // O6's check on the install: every month the sample took money in ticks, with no difference that is not there.
        const e = (await loadEarnings(await at.port("finance")))!;
        expect(e.differs ?? {}).toEqual({});
        for (const m of new Set(sample.map((p) => monthOf(str(p["paid_at"]).slice(0, 10))))) expect(e.checked, `the check of ${m}`).toContain(m);
      });

      it("a sale writes its lines: the school's sale and VAT, and Kofi's share by Earnings' rule", async () => {
        const lines = await linesOf(owner, kept);
        const by = (kind: string) => lines.filter((l) => l["kind"] === kind);
        expect(by("sale").map((l) => cents(l["amount"]))).toEqual([7257]);
        expect(by("vat").map((l) => cents(l["amount"]))).toEqual([-1357]);
        // An outside payment carries no service's fee (Adminium alone fills it, for a payment taken online).
        expect(by("fee")).toEqual([]);
        // 50 % of €72.57 less €13.57 VAT.
        expect(by("share").map((l) => [str(l["payee_id"]), cents(l["amount"])])).toEqual([[str(kofi["id"]), 2950]]);
        expect(by("share")[0]!["label"]).toBeTruthy();
      });

      it("O6's monthly check holds the month's school's sale lines against its payments, on live data", async () => {
        const finance = await at.port("finance");
        const month = monthOf(owner.today());
        // Both sums as the rows stand: the school's own sale lines, and every payment taken this month but a voided one.
        const sums = async () => ({
          lines: (await finance.rows(L("lines"))).filter((l) => l["kind"] === "sale" && (l["payee_id"] === null || l["payee_id"] === undefined) && str(l["on"]).startsWith(month)).reduce((a, l) => a + cents(l["amount"]), 0),
          paid: (await finance.rows("payments")).filter((p) => p["voided"] !== true && str(p["paid_at"]).startsWith(month)).reduce((a, p) => a + cents(p["amount"]), 0),
        });
        const drawn = (e: NonNullable<Awaited<ReturnType<typeof loadEarnings>>>) => (e.checked.includes(month) ? "checked" : e.differs?.[month] === undefined ? "none" : { lines: cents(e.differs[month].lines), paid: cents(e.differs[month].paid) });
        const before = await sums();
        // This file's own sales are each €72.57 of it. The sample's may all lie in the month before, early in a month.
        expect(fileMade.size).toBe(3);
        expect(before.lines).toBeGreaterThanOrEqual(fileMade.size * 7257);
        expect(drawn((await loadEarnings(finance))!)).toEqual(before.lines === before.paid ? "checked" : before);
        // A payment Earnings never hears of moves the paid side alone: a voided one is left out of both, so a row the
        // school wrote straight into the table stands for it here (made by the owner, posted by nothing).
        const after = await sums();
        expect(drawn((await loadEarnings(finance))!)).toEqual(after.lines === after.paid ? "checked" : after);
      });

      it("a bundle's payment posts a sale of its offer, with the VAT in it: both sides of the check move together", async () => {
        const finance = await at.port("finance");
        const month = monthOf(owner.today());
        const bundle = (await owner.rows("offers")).find((o) => o["bundle"] === true && (o["course_id"] === null || o["course_id"] === undefined))!;
        const buyer = (await owner.rows("people")).find((p) => p["minor"] !== true)!;
        const before = (await loadEarnings(finance))!;
        const purchase = await owner.create("purchases", { buyer_id: buyer["id"], learner_id: buyer["id"], offer_id: bundle["id"], kind: "recorded", price: 120, net: 97.56, vat: 22.44, vat_rate: 23, currency: "EUR" });
        const payment = await owner.create("payments", { purchase_id: purchase["id"], amount: 120, currency: "EUR", method: "bank", paid_at: new Date().toISOString() });
        expect(str(payment["offer_id"])).toBe(str(bundle["id"]));
        const lines = await linesOf(owner, payment);
        expect(lines.filter((l) => l["kind"] === "sale").map((l) => [cents(l["amount"]), l["label"]])).toEqual([[12000, bundle["title"]]]);
        expect(lines.filter((l) => l["kind"] === "vat").map((l) => cents(l["amount"]))).toEqual([-2244]);
        // The month reads as it did: checked stays checked, a difference keeps its size.
        const after = (await loadEarnings(finance))!;
        expect(after.checked.includes(month)).toBe(before.checked.includes(month));
        const gap = (e: typeof after) => (e.differs?.[month] === undefined ? 0 : cents(e.differs[month].paid) - cents(e.differs[month].lines));
        expect(gap(after)).toBe(gap(before));
      });

      /**
       * A member's month paid at the desk, in a rehearsal (the owner manages payments): a pay-link membership started on
       * the school's page is a test one, its rows the owner's sample rows, and its month paid at the desk is written into
       * the app like a real payment, by hand (no service took it).
       */
      const memberMonth = async (name: string, n: number, transfer?: string) => {
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
        const table = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number; enabled?: boolean } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!;
        if (table.settings.enabled !== true) ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["link"] } }));
        const school = await openSchool(at);
        const rehearsing: School = {
          key: school.key,
          fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
            const headers = new Headers(init.headers);
            for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
            return school.fetch(input, { ...init, headers });
          }) as typeof fetch,
        };
        const member = await signIn(at, rehearsing, await reachable(at, name));
        const plan = (await owner.rows("membership_plans")).find((p) => p["active"] !== false && Number(p["price"]) > 0)!;
        // The school's terms, as its page shows them before Join (a version is published on the sample).
        const terms = await member.client.legal();
        const started = await member.client.memberships.start({ plan: str(plan["id"]), way: "link", legal: { version: String(terms.version), earlyStart: false } });
        const record = ok(await at.owner.get<{ data: { periods: { id: string; state: string }[] } }>(`/api/v1/payments/memberships/member?id=${encodeURIComponent(started.id)}`)).data;
        const period = record.periods[0]!;
        // Paid at the desk: in cash with no reference, or by bank transfer with its reference (LA59, 0.4.2).
        const way = transfer === undefined ? { way: "cash", reference: "" } : { way: "bank-transfer", reference: transfer };
        ok(await at.owner.post("/api/v1/payments/memberships/action", { id: started.id, action: "desk-payment", periodId: period.id, ...way, key: `desk${engine}000${String(n)}` }));
        const payment = (await owner.rows("payments")).filter((p) => str(p["plan_id"]) === str(plan["id"])).at(-1)!;
        expect(payment, "the desk payment's row in the app").toBeDefined();
        return { plan, payment };
      };

      /** Finance records money given back outside, by bank, on a day (Payments' record-refund, LA55). */
      const refund = async (payment: Row, amount: string, on: string) => {
        const schema = ok(await at.owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${at.connectionId}/schema`)).model.tables;
        const periods = schema.find((t) => /membership_periods$/.test(t.name))!;
        return ok(
          await at.callers.finance.post<{ data: { ref: string; refunded: string; left: string } }>("/api/v1/payments/record-refund", {
            connectionId: at.connectionId,
            table: periods.id,
            recordId: str(payment["period_id"]),
            payment: `row:${str(payment["id"])}`,
            amount,
            refundedOn: on,
          }),
        ).data;
      };

      it("Kofi reads his own payee and lines, and nobody else's", async () => {
        const instructor = await at.port("instructor");
        expect((await instructor.rows(L("payees"))).map((p) => str(p["id"]))).toEqual([str(kofi["id"])]);
        const lines = await instructor.rows(L("lines"));
        expect(lines.length).toBeGreaterThan(0);
        expect(new Set(lines.map((l) => str(l["payee_id"])))).toEqual(new Set([str(kofi["id"])]));
        // O6 as he sees it: his own block, every line of his (the sample's shares and this file's two), no buttons.
        const e = (await loadEarnings(instructor))!;
        expect(e.payees.map((p) => p.name)).toEqual(["Kofi Mensah"]);
        expect(new Set(e.lines.map((l) => l.id))).toEqual(new Set(lines.map((l) => `L${str(l["id"])}`)));
        expect(lines.filter((l) => !kofiBefore.has(str(l["id"]))).map((l) => [l["kind"], cents(l["amount"])])).toEqual([["share", 2950], ["share", 2950]]);
        expect(rightsOf(instructor)).toEqual({ issue: false, pay: false, correct: false });
        // The school's own lines are not his: finance reads them.
        const finance = await at.port("finance");
        expect(new Set((await finance.rows(L("lines"))).map((l) => str(l["payee_id"])))).toEqual(new Set(["", str(kofi["id"]), str(other["id"])]));
      });

      it("finance records a payout only while holding Earnings' own role; O6's buttons show only then", async () => {
        let finance = await at.port("finance");
        expect(rightsOf(finance)).toEqual({ issue: false, pay: false, correct: false });
        const month = monthOf(finance.today());
        let e = (await loadEarnings(finance))!;
        await expect(issue(finance, e, str(kofi["id"]), month, t)).rejects.toThrow();
        await expect(finance.create(L("payouts"), { payee_id: kofi["id"], amount: 1, paid_on: finance.today() })).rejects.toThrow();
        // The owner gives Beatriz "Earnings · finance" beside her app role.
        const role = ok(await at.owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles.find((r) => r.name === "Earnings · finance")!;
        expect(role).toBeDefined();
        ok(await at.owner.post(`/api/v1/users/${encodeURIComponent(finance.me().id!)}/roles`, { roleId: role.id }));
        finance = await at.port("finance");
        expect(rightsOf(finance)).toEqual({ issue: true, pay: true, correct: true });
        e = (await loadEarnings(finance))!;
        // What the statement files: every open line of Kofi's up to the month's end (the sample's shares and this file's).
        const open = (await finance.rows(L("lines"))).filter((l) => str(l["payee_id"]) === str(kofi["id"]) && (l["statement_id"] === null || l["statement_id"] === undefined) && str(l["on"]).slice(0, 10) <= monthEnd(month));
        const due = open.reduce((a, l) => a + cents(l["amount"]), 0);
        expect(due).toBeGreaterThanOrEqual(5900);
        await issue(finance, e, str(kofi["id"]), month, t);
        e = (await loadEarnings(finance))!;
        const st = e.statements.find((s) => s.payee === str(kofi["id"]) && s.month === month)!;
        expect(cents(st.amount)).toBe(due);
        await pay(finance, e, st, finance.today(), t("o6.outside"), t);
        e = (await loadEarnings(finance))!;
        const payout = e.lines.filter((l) => l.payee === str(kofi["id"]) && l.kind === "payout");
        expect(payout.map((l) => [cents(l.amount), l.ref])).toEqual([[-due, st.no]]);
        expect(cents((await finance.rows(L("payees"))).find((p) => str(p["id"]) === str(kofi["id"]))!["owed"])).toBe(0);
      });

      it("a share rule is changed from today by Earnings' own role; the head reads it and may not", async () => {
        const head = await at.port("head");
        const [rule] = rulesInForce((await head.rows(L("rules"))).filter((r) => str(r["payee_id"]) === str(kofi["id"])), head.today());
        await expect(setShare(head, rule!, "55", t)).rejects.toThrow();
        const finance = await at.port("finance");
        await setShare(finance, rule!, "55", t);
        const rows = (await finance.rows(L("rules"))).filter((r) => str(r["payee_id"]) === str(kofi["id"]));
        expect(rulesInForce(rows, finance.today()).map((r) => Number(r["percent"]))).toEqual([55]);
      });

      it("an affiliate reads their own Earnings lines from the school's pages, and nobody else's (LA54)", async () => {
        // An active affiliate of the sample, given a payee in Earnings by their code, and a referral rule of 10 %.
        const aff = (await owner.rows("affiliates")).find((a) => a["state"] === "active")!;
        const person = (await owner.rows("people")).find((p) => str(p["id"]) === str(aff["person_id"]))!;
        // The sample brings her as a payee by her link's code (LA58); a school without the sample adds her so.
        const payee = (await owner.rows(L("payees"))).find((p) => str(p["code"]) === str(aff["code"])) ?? (await owner.create(L("payees"), { name: str(person["name"]), kind: "affiliate", code: str(aff["code"]) }));
        await owner.update("affiliates", aff["id"], { payee_id: payee["id"] });
        const hersBefore = new Set((await owner.rows(L("lines"))).filter((l) => str(l["payee_id"]) === str(payee["id"])).map((l) => str(l["id"])));
        const appliesTo = str((await linesOf(owner, kept))[0]!["source_table"]).replace(/payments$/, "courses");
        await owner.create(L("rules"), { payee_id: payee["id"], kind: "referral", applies_table: appliesTo, percent: 10, base: "net" });
        // A sale through their code: Earnings writes their referral line, held 14 days.
        const course = courses.find((c) => (c["owner"] ?? "school") === "school")!;
        const offer = (await owner.rows("offers")).find((o) => str(o["course_id"]) === str(course["id"]))!;
        const buyer = (await owner.rows("people")).find((p) => p["minor"] !== true && str(p["id"]) !== str(person["id"]))!;
        const purchase = await owner.create("purchases", { buyer_id: buyer["id"], learner_id: buyer["id"], offer_id: offer["id"], affiliate_id: aff["id"], kind: "recorded", price: 72.57, net: 59, vat: 13.57, vat_rate: 23, currency: "EUR" });
        const payment = await owner.create("payments", { purchase_id: purchase["id"], amount: 72.57, currency: "EUR", method: "bank", paid_at: new Date().toISOString() });
        expect(str(payment["referral_code"])).toBe(str(aff["code"]));
        const all = (await owner.rows(L("lines"))).filter((l) => str(l["payee_id"]) === str(payee["id"]));
        const theirs = all.filter((l) => !hersBefore.has(str(l["id"])));
        expect(theirs.map((l) => [l["kind"], cents(l["amount"])])).toEqual([["referral", 590]]);
        // Signed in to the school's pages, S23 shows that line with its amount and the day it is payable.
        const school = await openSchool(at);
        const affiliate = await signIn(at, school, await reachable(at, str(person["name"])));
        const view = (await affiliate.port.referrals())!;
        const earned = view.lines.filter((l) => !l.own);
        expect(earned.length).toBe(all.filter((l) => l["kind"] !== "payout").length);
        expect(earned.map((l) => [l.title, Math.round(l.amount! * 100), l.payableFrom?.slice(0, 10)])).toContainEqual([theirs[0]!["label"], 590, str(theirs[0]!["payable_on"]).slice(0, 10)]);
        // The read is theirs alone: Kofi's lines are not reached, by a filter either, and nothing is written through it.
        const ref = Object.entries((await affiliate.client.config()).refs).find(([r, c]) => /lines_read(_\d+)?$/.test(r) && c.expose.includes("payable_on"))![0];
        expect((await affiliate.client.list<Row>(ref, { limit: 100 })).data.map((l) => str(l["id"])).sort()).toEqual(all.map((l) => str(l["id"])).sort());
        const kofis = new Set((await owner.rows(L("lines"))).filter((l) => str(l["payee_id"]) === str(kofi["id"])).map((l) => str(l["id"])));
        const filtered = (await affiliate.client.list<Row>(ref, { filter: { payee_id: str(kofi["id"]) } } as never).catch(() => ({ data: [] as Row[] }))).data;
        expect(filtered.filter((l) => kofis.has(str(l["id"]))), "a filter narrows within their own lines, never past them").toEqual([]);
        await expect(affiliate.client.create(ref, { payee_id: payee["id"], label: "mine now", amount: 1 })).rejects.toThrow();
      });

      /** Finance, holding Earnings' own role (O6 draws the Close button only then). */
      const financeWithRole = async (): Promise<StaffPort> => {
        let finance = await at.port("finance");
        if (!rightsOf(finance).issue) {
          const role = ok(await at.owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles.find((r) => r.name === "Earnings · finance")!;
          ok(await at.owner.post(`/api/v1/users/${encodeURIComponent(finance.me().id!)}/roles`, { roleId: role.id }));
          finance = await at.port("finance");
        }
        expect(rightsOf(finance).issue).toBe(true);
        return finance;
      };
      /** The member month Adminium makes for a period's payment (LA56), once it has. */
      const monthOfPayment = async (payment: Row): Promise<Row> =>
        until(async () => (await owner.rows("member_months")).find((m) => str(m["payment_id"]) === str(payment["id"])), "the member month", 60_000, 1_000);
      /** The lines a member month's close posted: Earnings names the member month as their source. */
      const linesOfMonth = async (port: StaffPort, mm: Row) => (await port.rows(L("lines"))).filter((l) => str(l["source_row"]) === str(mm["id"]) && /member_months$/.test(str(l["source_table"])));

      it("a member's month posts nothing when paid; closed with no lesson completed, it is a sale of its plan with the school's VAT", async () => {
        const finance = await financeWithRole();
        const paidMonth = monthOf(finance.today());
        const gapOf = (e: Earnings) => (e.differs?.[paidMonth] === undefined ? 0 : cents(e.differs[paidMonth].paid) - cents(e.differs[paidMonth].lines));
        const before = gapOf((await loadEarnings(finance))!);
        const { plan, payment } = await memberMonth("Tom Becker", 1);
        const rate = Number((await owner.rows("settings"))[0]!["vat_rate"] ?? 0);
        expect(Number(payment["vat_rate"])).toBe(rate);
        expect(payment["period_kind"]).toBe("period");
        const mm = await monthOfPayment(payment);
        expect([cents(mm["amount"]), mm["closed"], str(mm["person_id"])]).toEqual([cents(payment["amount"]), false, str(payment["member_id"])]);
        expect(await linesOf(owner, payment), "nothing posted for the payment").toEqual([]);
        // O6 says the month is open, and the check leaves its payment out rather than count it as a difference.
        const month = monthOf(str(mm["month"]));
        const open = (await loadEarnings(finance))!;
        expect(open.open?.find((o) => o.month === month)?.count).toBeGreaterThanOrEqual(1);
        expect(gapOf(open)).toBe(before);
        expect(await closeMonth(finance, month)).toBeGreaterThanOrEqual(1);
        const amount = cents(payment["amount"]);
        const lines = await linesOfMonth(owner, mm);
        expect(lines.filter((l) => l["kind"] === "sale").map((l) => [cents(l["amount"]), l["label"]])).toEqual([[amount, plan["name"]]]);
        expect(lines.filter((l) => l["kind"] === "vat").map((l) => cents(l["amount"]))).toEqual(rate > 0 ? [-Math.round((amount * rate) / (100 + rate))] : []);
        expect(lines.filter((l) => l["payee_id"] !== null && l["payee_id"] !== undefined)).toEqual([]);
        const closed = (await loadEarnings(finance))!;
        expect(closed.open ?? []).toEqual([]);
        expect(gapOf(closed), "closed, the month's lines and payments move together").toBe(before);
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
      });


      it("a refund given outside of a payment recorded by hand gives back the same share, dated the day it was given (LA55)", async () => {
        // Kofi is paid half of the plan's net (a rule on the plan, as on a course), so the closed month has a share.
        const tom = (await owner.rows("member_months")).find((m) => m["closed"] === true)!;
        const appliesTo = str((await linesOfMonth(owner, tom))[0]!["source_table"]).replace(/member_months$/, "membership_plans");
        await owner.create(L("rules"), { payee_id: kofi["id"], kind: "sale", applies_table: appliesTo, applies_row: str(tom["plan_id"]), percent: 50, base: "net" });
        const { payment } = await memberMonth("Ella Fischer", 3);
        const mm = await monthOfPayment(payment);
        await closeMonth(await financeWithRole(), monthOf(str(mm["month"])));
        const amount = cents(payment["amount"]);
        const rate = Number(payment["vat_rate"] ?? 0);
        const net = amount - Math.round((amount * rate) / (100 + rate));
        const share = (await linesOfMonth(owner, mm)).filter((l) => l["kind"] === "share");
        expect(share.map((l) => [str(l["payee_id"]), cents(l["amount"])])).toEqual([[str(kofi["id"]), Math.round(net / 2)]]);
        const before = new Set((await owner.rows(L("lines"))).map((l) => str(l["id"])));
        // Finance records the whole payment given back by bank yesterday (Payments' record-refund: the right to refund).
        const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
        const given = await refund(payment, String(payment["amount"]), yesterday);
        expect(cents(given.left)).toBe(0);
        const events = (await owner.rows("money_events")).filter((e) => str(e["payment_id"]) === str(payment["id"]));
        expect(events.map((e) => [e["kind"], cents(e["amount"]), e["source"]])).toEqual([["refund", amount, "staff"]]);
        // Earnings gives back on every line the payment made: the school's sale and VAT, and Kofi's share, all of it (a
        // share still held is taken back as refused, one already payable as refunded).
        const back = (await owner.rows(L("lines"))).filter((l) => !before.has(str(l["id"])));
        expect(back.filter((l) => str(l["payee_id"]) === str(kofi["id"])).map((l) => cents(l["amount"]))).toEqual([-Math.round(net / 2)]);
        const school = back.filter((l) => str(l["payee_id"]) === "");
        expect(school.reduce((a, l) => a + cents(l["amount"]), 0)).toBe(-net);
        expect(back.every((l) => str(l["on"]).slice(0, 10) === yesterday), "dated the day it was given").toBe(true);
      });

      it("a course bought online and withdrawn from inside its 14 days: the refund asked of the service, the course closed at once (S5, D55)", async () => {
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
        const payable = ok(await at.owner.get<{ data: { profiles: { id: string; tableName: string; enabled: boolean }[] } }>("/api/v1/payments/payables")).data.profiles.find((p) => /purchases$/.test(p.tableName))!;
        if (!payable.enabled) ok(await at.owner.patch(`/api/v1/payments/payables/${payable.id}`, { enabled: true }));
        const school = await openSchool(at);
        const rehearsing: School = {
          key: school.key,
          fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
            const headers = new Headers(init.headers);
            for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
            return school.fetch(input, { ...init, headers });
          }) as typeof fetch,
        };
        const learner = await signIn(at, rehearsing, await reachable(at, "André Pires"));
        andre = learner;
        const person = str((await owner.rows("people")).find((p) => p["name"] === "André Pires")!["id"]);
        const enrolled = new Set((await owner.rows("enrolments")).filter((e) => str(e["person_id"]) === person).map((e) => str(e["course_id"])));
        const offer = (await owner.rows("offers")).find((o) => o["state"] === "on_sale" && o["bundle"] !== true && o["seats"] !== true && Number(o["price"]) > 0 && o["course_id"] != null && !enrolled.has(str(o["course_id"])))!;
        const done = (await learner.port.enrol({ way: "buy", offerId: str(offer["id"]), parts: false, startNow: false })) as { kind: string; url: string };
        expect(done.kind).toBe("page");
        const attempt = await payOnDemo(at.owner, done.url);
        const bought = await until(async () => (await owner.rows("purchases")).find((p) => str(p["buyer_id"]) === person && str(p["offer_id"]) === str(offer["id"]) && p["state"] === "paid"), "the purchase paid", 60_000, 1_000);
        const payment = await until(async () => (await owner.rows("payments")).find((p) => str(p["purchase_id"]) === str(bought["id"])), "its payment", 60_000, 1_000);
        const lessonsOf = async () =>
          (await learner.client.list<Row>("lessons", { limit: 200 }).catch((e: unknown) => ((e as { status?: number }).status === 403 ? { data: [] as Row[] } : Promise.reject(e)))).data.filter((l) => str(l["course_id"]) === str(offer["course_id"]));
        await until(async () => ((await lessonsOf()).length > 0 ? true : undefined), "the course opened", 60_000, 1_000);
        expect((await linesOf(owner, payment)).filter((l) => l["kind"] === "sale").map((l) => cents(l["amount"]))).toEqual([cents(offer["price"])]);
        // The learner withdraws within 14 days, not having asked to start (D55), from their own money page (LA26):
        // Adminium writes the withdrawal under their declaration, closes the course at once and asks the service for
        // the whole price back; its dated money event gives Earnings' lines back as any refund does (LA55, LA59 above).
        const w = await learner.port.withdraw(str(bought["id"]), "André Pires", "pt-PT");
        expect([w.kind, cents(w.kept), cents(w.refund), w.state]).toEqual(["not_started", 0, cents(offer["price"]), "received"]);
        const row = (await owner.rows("withdrawals")).find((x) => str(x["purchase_id"]) === str(bought["id"]))!;
        expect([str(row["person_id"]), row["name"], row["language"], cents(row["refund"])]).toEqual([person, "André Pires", "pt-PT", cents(offer["price"])]);
        expect(Math.round((Date.parse(str(row["refund_by"])) - Date.parse(str(row["received_at"]))) / 86_400_000), "refunded by 14 days after").toBe(14);
        const asked = await until(
          async () => ok(await at.owner.get<{ data: { rows: { kind: string; refs: { attempt: string }; amount: string; state: string }[] } }>("/api/v1/payments/activity")).data.rows.find((r) => r.kind === "refund" && r.refs.attempt === attempt),
          "the refund asked of the service",
          60_000,
          1_000,
        );
        expect([asked.amount, ["pending", "succeeded"].includes(asked.state)]).toEqual([Number(offer["price"]).toFixed(2), true]);
        await until(async () => ((await lessonsOf()).length === 0 ? true : undefined), "the course closed", 60_000, 1_000);
        const enrolment = (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === person && str(e["course_id"]) === str(offer["course_id"]))!;
        expect([enrolment["purchase_state"], enrolment["purchase_open"]]).toEqual(["withdrawn", 0]);
        // The receipt (B3) goes to the buyer; a second ask is told it was withdrawn already.
        await until(async () => (await owner.rows("outbox")).find((m) => m["kind"] === "withdrawal_received" && str(m["withdrawal_id"]) === str(row["id"])), "the receipt", 60_000, 1_000);
        await expect(learner.port.withdraw(str(bought["id"]))).rejects.toMatchObject({ reason: "already" });
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
      }, 240_000);

      it("a live course started at once keeps the sessions had on withdrawal; the right given up, another's purchase and a named amount are refused (LA26, D55)", async () => {
        // André, signed in by the case above (one more sign-in link would spend the address's budget a later case needs).
        const learner = andre ?? (await signIn(at, await openSchool(at), await reachable(at, "André Pires")));
        const person = str((await owner.rows("people")).find((p) => p["name"] === "André Pires")!["id"]);
        const enrolled = new Set((await owner.rows("enrolments")).filter((e) => str(e["person_id"]) === person).map((e) => str(e["course_id"])));
        const sessions = await owner.rows("sessions");
        const offers = (await owner.rows("offers")).filter((o) => o["state"] === "on_sale" && o["bundle"] !== true && o["seats"] !== true && Number(o["price"]) > 0 && o["course_id"] != null);
        const live = offers.find((o) => o["kind"] !== "recorded" && !enrolled.has(str(o["course_id"])) && sessions.filter((x) => str(x["course_id"]) === str(o["course_id"])).length >= 2)!;
        expect(live, "a live offer André holds nothing of, with two sessions").toBeDefined();
        // A purchase paid at the desk (D4), now: what a withdrawal gives back is the purchase's, worked out by the app.
        const paidAtDesk = async (offer: Row, more: Row): Promise<Row> => {
          const made = await owner.create("purchases", { buyer_id: person, offer_id: offer["id"], currency: "EUR", ...more });
          const paid = await owner.create("payments", { purchase_id: made["id"], amount: Number(made["price"]), currency: "EUR", method: "bank", paid_at: new Date().toISOString() });
          fileMade.add(str(paid["id"]));
          // The money is in: the head marks it paid (the source door's, `holds:@:enrol`), and the course opens.
          await new Promise((r) => setTimeout(r, 2_000));
          if ((await owner.rows("purchases")).find((p) => str(p["id"]) === str(made["id"]))!["state"] !== "paid") await (await at.port("head")).update("purchases", made["id"] as string, { state: "paid" });
          return until(async () => (await owner.rows("purchases")).find((p) => str(p["id"]) === str(made["id"]) && p["state"] === "paid"), "the purchase paid", 60_000, 1_000);
        };
        // The offer sells 8 sessions; André asked to start at once (the service text) and had 2 of them.
        await owner.update("offers", live["id"], { sessions: 8 });
        const bought = await paidAtDesk(live, { start_now: "service" });
        expect([bought["sessions_of"], Number(bought["no_right"])]).toEqual([8, 0]);
        await until(async () => (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === person && str(e["purchase_id"]) === str(bought["id"])), "the course opened", 60_000, 1_000);
        for (const session of sessions.filter((x) => str(x["course_id"]) === str(live["course_id"])).slice(0, 2)) await owner.create("attendance", { session_id: session["id"], person_id: person, mark: "present", by: "staff" });
        const price = cents(bought["price"]);
        const kept = Math.round((price * 2) / 8);
        const counted = await until(async () => (await owner.rows("purchases")).find((p) => str(p["id"]) === str(bought["id"]) && Number(p["sessions_had"]) === 2), "two sessions had, on the purchase", 60_000, 1_000);
        expect([cents(counted["kept"]), cents(counted["refund"])]).toEqual([kept, price - kept]);
        const w = await learner.port.withdraw(str(bought["id"]), "André Pires");
        expect([w.kind, w.sessionsHad, w.sessionsOf, cents(w.kept), cents(w.refund)]).toEqual(["service", 2, 8, kept, price - kept]);
        expect((await owner.rows("purchases")).find((p) => str(p["id"]) === str(bought["id"]))!["state"]).toBe("withdrawn");

        const ref = await learner.raw.ref("purchases", "read");
        const reason = (p: Promise<unknown>) => p.then(() => "allowed", (e: unknown) => str((e as { reason?: string }).reason ?? (e as { status?: number }).status));
        const recorded = offers.find((o) => o["kind"] === "recorded" && !enrolled.has(str(o["course_id"])) && str(o["id"]) !== str(live["id"]))!;
        // A digital course started at once with the box: no right (D13).
        const started = await paidAtDesk(recorded, { start_now: "digital" });
        expect(await reason(learner.port.withdraw(str(started["id"])))).toBe("no-right");
        // (Past the 14 days from the payment, `window`: Adminium's own three-engine case; a payment's moment is its.)
        // A browser that names what comes back is refused; somebody else's purchase is not there; nothing is written.
        const before = (await owner.rows("withdrawals")).length;
        expect(await reason(learner.raw.send("POST", `/public/records/${ref}/${str(started["id"])}/withdraw`, { refund: 1 }))).toBe("422");
        const theirs = (await owner.rows("purchases")).find((p) => str(p["buyer_id"]) !== person && p["state"] === "paid")!;
        expect(await reason(learner.raw.send("POST", `/public/records/${ref}/${str(theirs["id"])}/withdraw`, {}))).toBe("404");
        expect((await owner.rows("withdrawals")).length).toBe(before);
      }, 300_000);

      it("a desk payment recorded with a bank transfer's reference is still refunded outside, through record-refund (LA59)", async () => {
        const { payment } = await memberMonth("Bruno Teixeira", 5, `TRF-${engine}-0005`);
        expect(str(payment["payment_ref"])).toBe(`TRF-${engine}-0005`);
        const mm = await monthOfPayment(payment);
        await closeMonth(await financeWithRole(), monthOf(str(mm["month"])));
        const amount = cents(payment["amount"]);
        const before = new Set((await owner.rows(L("lines"))).map((l) => str(l["id"])));
        const given = await refund(payment, (amount / 200).toFixed(2), new Date().toISOString().slice(0, 10));
        expect(cents(given.left)).toBe(amount - Math.round(amount / 2));
        const events = (await owner.rows("money_events")).filter((e) => str(e["payment_id"]) === str(payment["id"]));
        expect(events.map((e) => [e["kind"], e["source"]])).toEqual([["refund", "staff"]]);
        // Its member month's sale is given back by half (the refund's own lines, sourced by its money event).
        const back = (await owner.rows(L("lines"))).filter((l) => !before.has(str(l["id"])) && l["kind"] === "refund" && (l["payee_id"] === null || l["payee_id"] === undefined));
        expect(back.map((l) => cents(l["amount"]))).toEqual([-Math.round(amount / 2)]);
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
      });

      it("a member's month is shared by the lessons the membership opened, at the close: each course's slice a sale of it, once, none to a course bought apart; a late lesson and a part refund keep it exact (LA56)", async () => {
        const kofiRule = (await owner.rows(L("rules"))).find((r) => str(r["payee_id"]) === str(kofi["id"]) && r["kind"] === "sale" && /courses$/.test(str(r["applies_table"])))!;
        const kofiCourse = courses.find((c) => str(c["id"]) === str(kofiRule["applies_row"]))!;
        const lessons = await owner.rows("lessons");
        const timed = (course: Row) => lessons.filter((l) => str(l["course_id"]) === str(course["id"]) && Number(l["minutes"]) > 0);
        const otherRule = (await owner.rows(L("rules"))).find((r) => str(r["payee_id"]) === str(other["id"]) && r["kind"] === "sale")!;
        const otherCourse = courses.find((c) => str(c["id"]) === str(otherRule["applies_row"]))!;
        expect(timed(otherCourse).length, "the other course has a lesson to watch").toBeGreaterThan(0);
        expect(timed(kofiCourse).length, "Kofi's course has three lessons to watch").toBeGreaterThanOrEqual(3);
        const finance = await financeWithRole();
        const checkBefore = (await loadEarnings(finance))!;
        const { payment } = await memberMonth("Grace Kim", 4);
        const member = str(payment["member_id"]);
        expect(member).not.toBe("");
        const mm = await monthOfPayment(payment);
        const watch = async (lesson: Row) => owner.create("progress", { person_id: member, lesson_id: lesson["id"], seconds: Number(lesson["minutes"]) * 60 });
        // Kofi's course opened by the plan, the other by a credit, and a third the member bought: its lesson pays its
        // instructor through its own sale, so it never counts in the membership's split.
        const bought = courses.find((c) => c["id"] !== kofiCourse["id"] && c["id"] !== otherCourse["id"] && (c["owner"] ?? "school") === "school" && timed(c).length > 0)!;
        const enrol = async (course: Row, way: string) => {
          const had = (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === member && str(e["course_id"]) === str(course["id"]));
          if (had === undefined) await owner.create("enrolments", { person_id: member, course_id: course["id"], way, starts_at: new Date().toISOString() });
          else await owner.update("enrolments", had["id"], { way, state: "active" });
        };
        await enrol(kofiCourse, "membership");
        await enrol(otherCourse, "credit");
        await enrol(bought, "paid");
        // Two lessons of Kofi's course and one of the other, completed this month; and one of the bought course.
        for (const lesson of [...timed(kofiCourse).slice(0, 2), timed(otherCourse)[0]!, timed(bought)[0]!]) await watch(lesson);
        const month = monthOf(str(mm["month"]));
        const months = async () => (await owner.rows("course_months")).filter((c) => str(c["person_id"]) === member);
        const counted = await until(async () => {
          const rows = await months();
          const by = (course: Row) => Number(rows.find((r) => str(r["course_id"]) === str(course["id"]))?.["lessons"] ?? 0);
          return by(kofiCourse) === 2 && by(otherCourse) === 1 ? rows : undefined;
        }, "the member's course months, counted", 60_000, 1_000);
        // The bought course's lesson made no course month: nothing of the membership goes to it.
        expect(counted.some((r) => str(r["course_id"]) === str(bought["id"]))).toBe(false);
        // The month is the completion's, on the school's calendar.
        const done = (await owner.rows("progress")).filter((p) => str(p["person_id"]) === member);
        const zone = finance.zone();
        for (const r of counted) expect(monthOf(str(r["month"]))).toBe(monthOf(zonedDay(str(done[0]!["completed_at"]), zone)));
        expect(counted.every((r) => monthOf(str(r["month"])) === month)).toBe(true);
        expect(await linesOfMonth(owner, mm)).toEqual([]);
        // Finance closes the month: two thirds of the payment a sale of Kofi's course, one third of the other's.
        expect(await closeMonth(finance, month)).toBe(1);
        const amount = cents(payment["amount"]);
        const vat = cents(mm["vat"]);
        const [toKofi, toOther] = splitCents(amount, [2, 1]);
        const [vatKofi, vatOther] = splitCents(vat, [2, 1]);
        const lines = await linesOfMonth(owner, mm);
        const sales = lines.filter((l) => l["kind"] === "sale").map((l) => [cents(l["amount"]), l["label"]]);
        expect(sales.sort()).toEqual([[toKofi, kofiCourse["title"]], [toOther, otherCourse["title"]]].sort());
        expect(sales.some(([, label]) => label === bought["title"]), "the bought course takes no slice").toBe(false);
        expect(lines.filter((l) => l["kind"] === "vat").reduce((a, l) => a + cents(l["amount"]), 0)).toBe(-vat);
        // Each course's rule in force pays its instructor on its slice, by the rule's percent of the slice less VAT (no fee).
        const today = finance.today();
        const inForce = (payee: Row, course: Row) =>
          rules.find((r) => str(r["payee_id"]) === str(payee["id"]) && r["kind"] === "sale" && str(r["applies_row"]) === str(course["id"]) && str(r["from_on"] ?? "") <= today && (str(r["to_on"] ?? "") === "" || str(r["to_on"]) >= today))!;
        const rules = await owner.rows(L("rules"));
        const shareOf = (slice: number, vatOf: number, rule: Row) => Math.round(((slice - vatOf) * Number(rule["percent"])) / 100);
        const kofiShare = lines.filter((l) => l["kind"] === "share" && str(l["payee_id"]) === str(kofi["id"]));
        expect(kofiShare.map((l) => cents(l["amount"]))).toEqual([shareOf(toKofi!, vatKofi!, inForce(kofi, kofiCourse))]);
        expect(lines.filter((l) => l["kind"] === "share" && str(l["payee_id"]) === str(other["id"])).map((l) => cents(l["amount"]))).toEqual([shareOf(toOther!, vatOther!, inForce(other, otherCourse))]);
        // O6's card, member by member: this member's month, their lessons in each payee's courses and what each was paid.
        const card = (await loadEarnings(finance))!.shares.find((x) => x.member === member && x.month === month)!;
        expect([card.total, card.lessons[str(kofi["id"])], card.lessons[str(other["id"])], cents(card.gross)]).toEqual([3, 2, 1, amount]);
        expect([cents(card.amounts[str(kofi["id"])] ?? 0), cents(card.amounts[str(other["id"])] ?? 0)]).toEqual([shareOf(toKofi!, vatKofi!, inForce(kofi, kofiCourse)), shareOf(toOther!, vatOther!, inForce(other, otherCourse))]);
        // Closed once: closing again, or ticking the member month closed again, posts nothing.
        const count = (await owner.rows(L("lines"))).length;
        expect(await closeMonth(finance, month)).toBe(0);
        await finance.update("member_months", mm["id"] as string, { closed: false }).catch(() => undefined);
        await finance.update("member_months", mm["id"] as string, { closed: true }).catch(() => undefined);
        expect((await owner.rows(L("lines"))).length).toBe(count);
        // A lesson completed after the close counts in the month it was completed in; the closed month's lines stay.
        await watch(timed(kofiCourse)[2]!);
        await until(async () => ((await months()).some((r) => Number(r["lessons"]) === 3) ? true : undefined), "the late lesson, counted", 60_000, 1_000);
        expect((await owner.rows(L("lines"))).length).toBe(count);
        // The check: the month's lines still equal its payments as they did before this member paid.
        const checkAfter = (await loadEarnings(finance))!;
        const paidMonth = monthOf(str(payment["paid_at"]).slice(0, 10));
        const gap = (e: typeof checkAfter) => (e.differs?.[paidMonth] === undefined ? 0 : cents(e.differs[paidMonth].paid) - cents(e.differs[paidMonth].lines));
        expect(gap(checkAfter)).toBe(gap(checkBefore));
        // A part refund after the close finds every slice by the payment and gives back in proportion.
        const before = new Set((await owner.rows(L("lines"))).map((l) => str(l["id"])));
        const half = (amount / 200).toFixed(2);
        await refund(payment, half, new Date().toISOString().slice(0, 10));
        const back = (await owner.rows(L("lines"))).filter((l) => !before.has(str(l["id"])));
        const kofiBack = back.filter((l) => str(l["payee_id"]) === str(kofi["id"])).reduce((a, l) => a + cents(l["amount"]), 0);
        expect(Math.abs(kofiBack + Math.round(kofiShare.reduce((a, l) => a + cents(l["amount"]), 0) / 2))).toBeLessThanOrEqual(1);
        expect(gap((await loadEarnings(finance))!)).toBe(gap(checkBefore));
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
      }, 240_000);
    });
  });
});
