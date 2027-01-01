/**
 * WHAT A PAYMENT OPENS, AND WHAT CLOSES WITH IT, ON EVERY ENGINE, in Adminium's test mode.
 *
 * Nobody buys before they have said how old they are. Money given back closes the course, and brings no certificate. Who
 * pays again has the course again, whatever had closed it: a refund, the school, its last day, whole or in parts. And it
 * is theirs for as long as that payment holds: given back, it is closed as it was before.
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

      const place = async (v: Visitor) => (await theirs(v, "enrolments"))[0]!;
      /** The last purchase still paid for moves on: refunded, withdrawn, disputed. */
      const turns = async (v: Visitor, state: string, from = "paid") => {
        const purchase = (await theirs(v, "purchases", "buyer_id")).filter((p) => p["state"] === from).sort((a, b) => num(a["id"]) - num(b["id"])).at(-1)!;
        await owner.update("purchases", purchase["id"], { state });
      };
      /** Shut, now and after everything Adminium does a moment later; and no certificate, not even by hand. */
      const shut = async (v: Visitor, name: string) => {
        expect(await opens(v), name).toBe(false);
        expect(await v.port.holdings(), name).toMatchObject([{ state: "ended" }]);
        const e = await place(v);
        expect(num(e["stands"]), JSON.stringify(e)).toBe(0);
        expect(dueFor(await loadCertificates(owner), owner.me(), ALL_COURSES).map((x) => x.student)).not.toContain(name);
        expect(await status(owner.update("enrolments", e["id"], { certify_asked: true }))).toBe(403);
      };
      /** What Adminium does after a payment is done: the enrolment runs, its last day is moved on. */
      const settled = (v: Visitor) =>
        until(async () => { const e = await place(v); return e["state"] === "active" && num(e["bought_since_end"]) === 0 ? true : undefined; }, "the enrolment running again", 120_000, 1_000);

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

      it("bought again after the school had ended or paused it, or after its last day: money given back, it is closed again", async () => {
        const cases: [string, string, Row, Row | null, string][] = [
          ["Ada Endt", "ada", {}, { state: "ended" }, "refunded"],
          ["Ben Endt", "ben", {}, { state: "ended" }, "withdrawn"],
          ["Cem Halt", "cem", {}, { state: "paused" }, "refunded"],
          ["Dia Past", "dia", { ends_at: day(-2) }, null, "refunded"],
          ["Eli Past", "eli", { ends_at: day(-2) }, null, "disputed"],
        ];
        const all: { v: Visitor; name: string; how: string }[] = [];
        for (const [name, mail, more, then, how] of cases) {
          const v = await joins(at, { name, email: `${mail}@tessera-learners.dev` }, "adult", at.owner);
          const e = await enrolledByTheOffice(v, more);
          if (then !== null) await owner.update("enrolments", e["id"], then);
          expect(await opens(v), name).toBe(false);
          await wait(1_500);
          await pays(v);
          await opened(v, `${name}'s course`);
          expect(await v.port.holdings(), name).toMatchObject([{ state: "active" }]);
          all.push({ v, name, how });
        }
        for (const { v, name, how } of all) {
          await settled(v);
          expect(num((await place(v))["stands"]), name).toBe(1);
          await turns(v, how);
          await shut(v, name);
        }
        await wait(5_000);
        for (const { v, name } of all) await shut(v, name);

        // Bought once more, and given back once more.
        const [ada, , , dia, eli] = all as [(typeof all)[0], unknown, unknown, (typeof all)[0], (typeof all)[0]];
        for (const { v, name } of [ada, dia]) {
          await pays(v);
          await opened(v, `${name}'s course, a third time`);
          await turns(v, "refunded");
          await shut(v, name);
        }
        // The dispute is won: the payment holds, and the course is theirs.
        await turns(eli.v, "paid", "disputed");
        await opened(eli.v, "the course, its dispute won");
        // Given back by the school itself, a place needs no payment.
        const given = (await place(ada.v))["id"];
        await owner.update("enrolments", given, { state: "ended" });
        await wait(1_500);
        await owner.update("enrolments", given, { state: "active" });
        expect(await opens(ada.v), "a place the school gave again").toBe(true);
        await owner.update("enrolments", (await place(dia.v))["id"], { ends_at: day(20) });
        expect(await opens(dia.v), "a new last day from the school").toBe(true);
      }, 900_000);

      it("who still has a place from the school keeps it when a purchase is given back", async () => {
        const fay = await joins(at, { name: "Fay Hold", email: "fay@tessera-learners.dev" }, "adult", at.owner);
        const e = await enrolledByTheOffice(fay, { ends_at: day(30) });
        // Ended once, and given again before she buys: the school's place.
        await owner.update("enrolments", e["id"], { state: "ended" });
        await wait(1_500);
        await owner.update("enrolments", e["id"], { state: "active" });
        await wait(1_500);
        // The page sells no course she has; the office writes the sale down.
        const sale = await owner.create("purchases", { buyer_id: Number((await fay.port.me())!.id), offer_id: offer["id"], price: 90, state: "waiting" });
        await owner.update("purchases", sale["id"], { state: "paid" });
        await until(async () => (num((await place(fay))["is_bought"]) === 1 ? true : undefined), "the sale on her place", 60_000, 1_000);
        await turns(fay, "refunded");
        await wait(5_000);
        expect(await opens(fay)).toBe(true);
        expect(num((await place(fay))["stands"])).toBe(1);
      }, 200_000);

      it("a dispute that is won opens nothing the school ended meanwhile", async () => {
        const gus = await joins(at, { name: "Gus Won", email: "gus@tessera-learners.dev" }, "adult", at.owner);
        const e = await enrolledByTheOffice(gus);
        await owner.update("enrolments", e["id"], { state: "ended" });
        await wait(1_500);
        await pays(gus);
        await opened(gus, "the course, paid for");
        await settled(gus);
        await turns(gus, "disputed");
        await shut(gus, "Gus Won");
        await owner.update("enrolments", e["id"], { state: "ended" });
        await wait(1_500);
        await turns(gus, "paid", "disputed");
        await wait(8_000);
        expect(await place(gus)).toMatchObject({ state: "ended" });
        await shut(gus, "Gus Won");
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

        // It stops with parts unpaid: closed, as it was before.
        ok(await at.owner.post("/api/v1/payments/memberships/action", { id, action: "cancel-now", refund: null }));
        await until(async () => ((await opens(pip)) ? undefined : true), "the course closed again", 60_000, 1_000);
        await shut(pip, "Pip Lane");

        // Every part paid (one part here) after the school had ended it: hers. (A part given back is
        // `manifest/paid-again.test.ts`: in test mode Adminium writes no refund into the school's own records.)
        const whole = await owner.create("membership_plans", { name: "English A1 in one part", price: 90, period: "month", period_count: 1, covers: "collection", content_kind: "recorded", max_periods: 1, parts_course_id: course["id"], active: true });
        const ria = await joins(at, { name: "Ria Teil", email: "ria@tessera-learners.dev" }, "adult", at.owner);
        const hers = await enrolledByTheOffice(ria);
        await owner.update("enrolments", hers["id"], { state: "ended" });
        await wait(1_500);
        const joined = await ria.client.memberships.start({ plan: str(whole["id"]), way: "link", legal: { version: String((await ria.client.legal()).version), earlyStart: true } });
        await payOnDemo(at.owner, joined.url ?? (await ria.client.memberships.pay(joined.id)).url!);
        await opened(ria, "the course, its only part paid");
        ok(await at.owner.post("/api/v1/payments/memberships/action", { id: joined.id, action: "cancel-now", refund: null }));
        await until(async () => (num((await place(ria))["bought_in_parts"]) === 1 ? true : undefined), "every part paid", 60_000, 1_000);
        await settled(ria);
        expect(await opens(ria)).toBe(true);
        expect(num((await place(ria))["stands"])).toBe(1);
      }, 300_000);
    });
  });
});
