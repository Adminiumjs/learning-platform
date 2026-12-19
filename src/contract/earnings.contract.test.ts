/**
 * THE EARNINGS ADD-ON BESIDE THE APP, ON A BUILT ADMINIUM (plan 92, D48; O4, O6).
 *
 * Earnings keeps the ledger and the share rules; the app posts to it. Each case runs as the person who does it:
 *
 *   a sale        a course's payment posts its sale: the school's lines (sale, VAT) and Kofi's share by the rule
 *                 Earnings keeps on his course (50 % of the price less VAT and any service's fee);
 *   a refund      a money event on a payment gives back on every line it made: a todo (LA55), as a money event is
 *                 Adminium's to write for a payment taken online, and the server under test takes none;
 *   own lines     Kofi, signed in as the instructor, reads his own payee, lines and statements, and nobody else's;
 *   finance       Beatriz in finance reads every payee's lines; a statement, a payout and a share rule are Earnings' own
 *                 role's to write ("Earnings · finance"): refused without it, recorded with it, and O6 shows the
 *                 buttons only then;
 *   the check     O6's monthly check holds the month's school's sale lines against its payments, as worked out from the
 *                 rows; a bundle's payment posts a sale of its offer, so both sides move together;
 *   a member      a pay-link membership started in a rehearsal, its month paid at the desk: a sale of its plan with the
 *                 school's VAT; the per-member share by completed lessons waits on LA56;
 *   the sample    added to a live install, its payments post nothing (sample rows never do): a todo (LA58);
 *   an affiliate  reads their own lines from the school's pages once a public entry reaches an add-on's table (LA54).
 *
 * Runs where `contract.test.ts` runs, with the Earnings add-on built (`testing/addOns.ts`, `EARNINGS_ADD_ON`); four
 * ports from `EARNINGS_PORT_BASE` (5211).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { issue, pay } from "../screens/staff/Earnings.tsx";
import { rulesInForce, setShare } from "../screens/staff/Instructors.tsx";
import { earningsTable, loadEarnings, monthOf, rightsOf } from "../staff/earnings.ts";
import type { Row, StaffPort } from "../staff/port.ts";
import { EARNINGS_ADD_ON, earningsMissing, packAddOn } from "../testing/addOns.ts";
import { openSchool, reachable, signIn, type School } from "../testing/learners.ts";
import { ENGINES, missing, ok, serverVersion } from "../testing/contract-harness.ts";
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
      let courses: Row[];
      const linesOf = async (port: StaffPort, payment: Row) => (await port.rows(L("lines"))).filter((l) => str(l["source_row"]) === str(payment["id"]) && /payments$/.test(str(l["source_table"])));

      /** A purchase of the course's offer, paid outside Adminium (D4): €72.57 with 23 % VAT in it, no service's fee. */
      const sell = async (course: Row): Promise<Row> => {
        const offer = (await owner.rows("offers")).find((o) => str(o["course_id"]) === str(course["id"]))!;
        const buyer = (await owner.rows("people")).find((p) => p["minor"] !== true)!;
        const purchase = await owner.create("purchases", { buyer_id: buyer["id"], learner_id: buyer["id"], offer_id: offer["id"], kind: "recorded", price: 72.57, net: 59, vat: 13.57, vat_rate: 23, currency: "EUR" });
        expect(str(purchase["course_id"]), "the purchase carries the course its offer sells").toBe(str(course["id"]));
        return owner.create("payments", { purchase_id: purchase["id"], amount: 72.57, currency: "EUR", method: "bank", paid_at: new Date().toISOString() });
      };

      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_earnings_${engine}${SUFFIX}`, { addOns: [packAddOn(EARNINGS_ADD_ON)] });
        owner = await at.port("owner");
        expect(owner.addOns()).toContain("earnings");
        courses = await owner.rows("courses");
        // Kofi is the instructor who signs in; his staff row links to his payee, which Earnings pays by its rule on his
        // course. A second payee is paid on another course: nothing of theirs is Kofi's to read.
        const staff = await owner.rows("staff");
        const kofiStaff = staff.find((s) => s["name"] === "Kofi Mensah")!;
        const kofiCourse = courses.find((c) => str(c["instructor_id"]) === str(kofiStaff["id"]))!;
        const otherCourse = courses.find((c) => c["id"] !== kofiCourse["id"] && (c["owner"] ?? "school") === "school")!;
        kofi = await owner.create(L("payees"), { name: "Kofi Mensah", kind: "instructor", tax_country: "PT", tax_number: "PT123456789" });
        other = await owner.create(L("payees"), { name: "Marta Ferreira", kind: "instructor" });
        await owner.update("staff", kofiStaff["id"], { user_id: (await at.port("instructor")).me().id, payee_id: kofi["id"] });
        expect(await owner.rows(L("rules"))).toEqual([]);
        // A rule names a table as a posting hands it over (`what`): read off a first sale's own lines, which name the
        // payments table that way, before any rule pays a share of it.
        const probe = await sell(otherCourse);
        const named = str((await linesOf(owner, probe))[0]?.["source_table"]);
        expect(named).toMatch(/payments$/);
        const appliesTo = named.replace(/payments$/, "courses");
        await owner.create(L("rules"), { payee_id: kofi["id"], kind: "sale", applies_table: appliesTo, applies_row: str(kofiCourse["id"]), percent: 50, base: "net-less-fee" });
        await owner.create(L("rules"), { payee_id: other["id"], kind: "sale", applies_table: appliesTo, applies_row: str(otherCourse["id"]), percent: 30, base: "net" });
        kept = await sell(kofiCourse);
        await sell(kofiCourse);
        await sell(otherCourse);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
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
        // The four course sales above are each €72.57 of it.
        expect(before.lines).toBeGreaterThanOrEqual(4 * 7257);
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

      it("a member's month, paid at the desk, posts a sale of its plan with the school's VAT; the check still matches", async () => {
        // A rehearsal (the owner manages payments): a pay-link membership started on the school's page is a test one,
        // its rows the owner's sample rows, and its month paid at the desk is written into the app like a real payment.
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
        const table = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!;
        ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["link"] } }));
        const school = await openSchool(at);
        const rehearsing: School = {
          key: school.key,
          fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
            const headers = new Headers(init.headers);
            for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
            return school.fetch(input, { ...init, headers });
          }) as typeof fetch,
        };
        const member = await signIn(at, rehearsing, await reachable(at, "Tom Becker"));
        const plan = (await owner.rows("membership_plans")).find((p) => p["active"] !== false && Number(p["price"]) > 0)!;
        // The school's terms, as its page shows them before Join (a version is published on the sample).
        const terms = await member.client.legal();
        const started = await member.client.memberships.start({ plan: str(plan["id"]), way: "link", legal: { version: String(terms.version), earlyStart: false } });
        const record = ok(await at.owner.get<{ data: { periods: { id: string; state: string }[] } }>(`/api/v1/payments/memberships/member?id=${encodeURIComponent(started.id)}`)).data;
        const period = record.periods[0]!;
        ok(await at.owner.post("/api/v1/payments/memberships/action", { id: started.id, action: "desk-payment", periodId: period.id, way: "bank-transfer", reference: `DESK-${engine}`, key: `desk${engine}0001` }));
        const payment = (await owner.rows("payments")).filter((p) => str(p["plan_id"]) === str(plan["id"])).at(-1)!;
        expect(payment, "the desk payment's row in the app").toBeDefined();
        const rate = Number((await owner.rows("settings"))[0]!["vat_rate"] ?? 0);
        expect(Number(payment["vat_rate"])).toBe(rate);
        const amount = cents(payment["amount"]);
        const lines = await linesOf(owner, payment);
        expect(lines.filter((l) => l["kind"] === "sale").map((l) => [cents(l["amount"]), l["label"]])).toEqual([[amount, plan["name"]]]);
        expect(lines.filter((l) => l["kind"] === "vat").map((l) => cents(l["amount"]))).toEqual(rate > 0 ? [-Math.round((amount * rate) / (100 + rate))] : []);
        // Nobody is paid on the plan yet (LA56).
        expect(lines.filter((l) => l["payee_id"] !== null && l["payee_id"] !== undefined)).toEqual([]);
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
      });

      it.todo(
        "the sample's payments reach Earnings, so its monthly check ticks on an install that added it: sample rows hand nothing over to a ledger, an app's rows for an add-on may bring none of its lines, and which rows are the sample's is kept in Adminium's own ledger, never served to the app (LA58)",
      );

      it.todo("LA56: a member's month shares its instructors' part by completed lessons, each course's slice a sale of the course and the leftover a sale of the plan, replacing the plan's sale");

      it.todo(
        "a refund gives back the same share (Earnings' `event` on a money event): a money event is Adminium's to write, for a payment taken online through a payment service, and a built Adminium under test has none to take or refund one (LA55)",
      );

      it("Kofi reads his own payee and lines, and nobody else's", async () => {
        const instructor = await at.port("instructor");
        expect((await instructor.rows(L("payees"))).map((p) => str(p["id"]))).toEqual([str(kofi["id"])]);
        const lines = await instructor.rows(L("lines"));
        expect(lines.length).toBeGreaterThan(0);
        expect(new Set(lines.map((l) => str(l["payee_id"])))).toEqual(new Set([str(kofi["id"])]));
        // O6 as he sees it: his own block, his month's two shares, no buttons.
        const e = (await loadEarnings(instructor))!;
        expect(e.payees.map((p) => p.name)).toEqual(["Kofi Mensah"]);
        expect(e.lines.filter((l) => l.date.startsWith(monthOf(instructor.today()))).map((l) => l.kind)).toEqual(["sale", "sale"]);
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
        await issue(finance, e, str(kofi["id"]), month, t);
        e = (await loadEarnings(finance))!;
        const st = e.statements.find((s) => s.payee === str(kofi["id"]) && s.month === month)!;
        // Kofi's two shares.
        expect(cents(st.amount)).toBe(5900);
        await pay(finance, e, st, finance.today(), t("o6.outside"), t);
        e = (await loadEarnings(finance))!;
        const payout = e.lines.filter((l) => l.payee === str(kofi["id"]) && l.kind === "payout");
        expect(payout.map((l) => [cents(l.amount), l.ref])).toEqual([[-5900, st.no]]);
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

      it.todo("LA54: an affiliate reads their own lines from the school's pages (a public entry on `@earnings/lines` through `affiliates.payee_id`, held by `mine`; Earnings 1.0.50's public read)");
    });
  });
});
