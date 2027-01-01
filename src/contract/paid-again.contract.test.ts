/**
 * WHAT A PAYMENT OPENS, AND WHAT CLOSES WITH IT, ON EVERY ENGINE, in Adminium's test mode.
 *
 * Nobody buys before they have said how old they are. Money given back closes the course, and brings no certificate. Who
 * pays again has the course again, whatever had closed it: a refund, the school, its last day, whole or in parts.
 *
 * Runs where `contract.test.ts` runs; four ports an engine from `PAID_PORT_BASE` (5601).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { offerOf, waysFormOf } from "../lib/courses.ts";
import { ALL_COURSES, dueFor, loadCertificates } from "../screens/staff/Certificates.tsx";
import { loadCourses, saveWays } from "../screens/staff/Courses.tsx";
import type { Row, StaffPort } from "../staff/port.ts";
import { ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { emptySchool, joins, mails, publishedCourse, type EmptySchool, type Visitor } from "../testing/emptySchool.ts";
import { payOnDemo } from "../testing/pay.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["PAID_PORT_BASE"] ?? 5601);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");
const str = (v: unknown) => String(v ?? "");
const num = (v: unknown) => Number(v ?? 0);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const status = (p: Promise<unknown>) => p.then(() => 200, (e: { status?: number }) => e.status ?? 0);

describe.skipIf(why !== null)(`paying for a course on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], n) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: EmptySchool;
      let owner: StaffPort;
      let course: Row;
      let lessons: Row[];
      let offer: Row;
      const buy = (v: Visitor) => v.port.enrol({ way: "buy", offerId: str(offer["id"]), parts: false, startNow: true, lang: "en-US" });
      const pays = async (v: Visitor) => {
        const page = await buy(v);
        if (page.kind !== "page") throw new Error(`no payment page: ${JSON.stringify(page)}`);
        await payOnDemo(at.owner, page.url);
      };
      const opens = (v: Visitor) => v.port.lesson(str(lessons[0]!["id"])).then(() => true, () => false);
      const opened = (v: Visitor, what: string) => until(async () => ((await opens(v)) ? true : undefined), what, 60_000, 1_000);
      const theirs = async (v: Visitor, table: string, by = "person_id") => {
        const me = (await v.port.me())!.id;
        return (await owner.rows(table)).filter((r) => str(r[by]) === me);
      };
      const enrolledByTheOffice = async (v: Visitor, more: Row = {}) =>
        owner.create("enrolments", { person_id: Number((await v.port.me())!.id), course_id: course["id"], way: "office", written_by: "staff", starts_at: day(-30), state: "active", ...more });

      beforeAll(async () => {
        at = await emptySchool(engine, PORT_BASE + n * 4, `lp_paid_${engine}${SUFFIX}`);
        owner = await at.port();
        ({ course, lessons } = await publishedCourse(owner, "English A1", ["Hello", "Goodbye", "Later"], { price: "90", course: { certificate_on: true } }));
        offer = (await owner.rows("offers"))[0]!;
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
      }, 600_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("nobody buys before they have said how old they are, whatever a page sends", async () => {
        const quiet = await joins(at, { name: "Quiet Age", email: "quiet@tessera-learners.dev" }, null, at.owner);
        await expect(buy(quiet)).rejects.toThrow();
        // Straight at the door, past every page.
        const raw = await status(quiet.client.create("purchases", { offer_id: offer["id"], sold_on: "page" }));
        expect([400, 403, 404, 409, 422]).toContain(raw);
        expect(await owner.rows("purchases")).toEqual([]);
        await quiet.port.confirmAge("adult");
        expect(await buy(quiet)).toMatchObject({ kind: "page" });
      }, 120_000);

      it("money given back closes the course and brings no certificate, by itself or by hand; paid again, it is theirs again", async () => {
        const bea = await joins(at, { name: "Bea Cole", email: "bea@tessera-learners.dev" }, "adult", at.owner);
        await pays(bea);
        await opened(bea, "her course");
        for (const l of lessons.slice(0, 2)) await bea.port.markDone(str(l["id"]), true);
        await wait(4_000);
        const [first] = (await theirs(bea, "purchases", "buyer_id")).filter((p) => p["state"] === "paid");
        await owner.update("purchases", first!["id"], { state: "refunded" });
        expect(await opens(bea)).toBe(false);
        expect(await bea.port.holdings()).toMatchObject([{ state: "ended" }]);
        const mark = (await mails(at.server)).length;
        // The one lesson she had left goes: she counts as finished, and holds nothing.
        await owner.remove("lessons", lessons[2]!["id"]);
        const [enrolment] = await theirs(bea, "enrolments");
        expect([num(enrolment!["complete"]), num(enrolment!["stands"]), num(enrolment!["certify"])]).toEqual([1, 0, 0]);
        expect(dueFor(await loadCertificates(owner), owner.me(), ALL_COURSES).map((x) => x.student)).not.toContain("Bea Cole");
        expect(await status(owner.update("enrolments", enrolment!["id"], { certify_asked: true }))).toBe(403);
        await wait(75_000);
        expect(await owner.rows("certificates")).toEqual([]);
        expect((await mails(at.server)).slice(mark).filter((m) => /certificate/i.test(m.subject))).toEqual([]);

        await pays(bea);
        await opened(bea, "her course, paid for again");
        expect(await bea.port.holdings()).toMatchObject([{ state: "active" }]);
        expect(await theirs(bea, "enrolments")).toHaveLength(1);
      }, 400_000);

      it("who pays for a course the school had ended, or after its last day, has it again", async () => {
        const kai = await joins(at, { name: "Kai Ude", email: "kai@tessera-learners.dev" }, "adult", at.owner);
        const ended = await enrolledByTheOffice(kai);
        expect(await opens(kai)).toBe(true);
        await owner.update("enrolments", ended["id"], { state: "ended" });
        expect(await opens(kai)).toBe(false);
        // An ended enrolment earns nothing either.
        expect(await status(owner.update("enrolments", ended["id"], { certify_asked: true }))).toBe(403);
        await pays(kai);
        await opened(kai, "the course the school had ended");

        const lou = await joins(at, { name: "Lou Park", email: "lou@tessera-learners.dev" }, "adult", at.owner);
        const past = await enrolledByTheOffice(lou, { ends_at: day(-2) });
        expect(await opens(lou)).toBe(false);
        await pays(lou);
        await opened(lou, "the course whose last day had passed");
        const [after] = await theirs(lou, "enrolments");
        expect(after).toMatchObject({ id: past["id"], state: "active" });
        expect(Date.parse(str(after!["ends_at"]))).toBeGreaterThan(Date.now() + 300 * 86_400_000);
      }, 300_000);

      it("who came with a class that is over, and then pays, has the course by what they paid", async () => {
        const mia = await joins(at, { name: "Mia Roth", email: "mia@tessera-learners.dev" }, "adult", at.owner);
        const klass = await owner.create("classes", { name: "A1 Mondays", course_id: course["id"], state: "planned" });
        const seated = await enrolledByTheOffice(mia, { class_id: klass["id"] });
        await owner.update("enrolments", seated["id"], { state: "ended" });
        expect(await opens(mia)).toBe(false);
        await pays(mia);
        await opened(mia, "the course, by what she paid");
      }, 200_000);

      it("paid for in parts after the school had ended it, it opens with the first part", async () => {
        const d = await loadCourses(owner);
        const row = d.courses.find((c) => str(c["id"]) === str(course["id"]))!;
        await saveWays(owner, d, row, { ...waysFormOf(row, offerOf(d.offers!, row), []), price: "90", parts: true }, t);
        const table = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!;
        ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["link", "provider"] } }));
        const plan = await owner.create("membership_plans", { name: "English A1 in 3 parts", price: 30, period: "month", period_count: 1, covers: "collection", content_kind: "recorded", max_periods: 3, parts_course_id: course["id"], active: true });
        const pip = await joins(at, { name: "Pip Lane", email: "pip@tessera-learners.dev" }, "adult", at.owner);
        const ended = await enrolledByTheOffice(pip);
        await owner.update("enrolments", ended["id"], { state: "ended" });
        expect(await opens(pip)).toBe(false);
        const { id } = await pip.client.memberships.start({ plan: str(plan["id"]), way: "link", legal: { version: String((await pip.client.legal()).version), earlyStart: true } });
        expect(await opens(pip), "nothing is paid yet").toBe(false);
        const record = ok(await at.owner.get<{ data: { periods: { id: string }[] } }>(`/api/v1/payments/memberships/member?id=${encodeURIComponent(id)}`)).data;
        ok(await at.owner.post("/api/v1/payments/memberships/action", { id, action: "desk-payment", periodId: record.periods[0]!.id, way: "cash", reference: "", key: `parts${engine}0001` }));
        await opened(pip, "the course, its first part paid");
      }, 300_000);
    });
  });
});
