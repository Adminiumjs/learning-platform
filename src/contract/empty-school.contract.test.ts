/**
 * FROM NOTHING TO A CERTIFICATE, ON A BUILT ADMINIUM, ON EVERY ENGINE.
 *
 * The whole way, in a school that starts empty and with nobody in the office helping: "Set up", a first course, its
 * price, published; a stranger makes an account with their e-mail, says how old they are, buys the course, pays on the
 * demo payment service in test mode, comes back still signed in, finishes every lesson, and has a certificate whose code
 * somebody else checks. Then a second learner, under age, who can't buy by themselves.
 *
 * Runs where `contract.test.ts` runs; four ports an engine from `EMPTY_SCHOOL_PORT_BASE` (5421).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { offerOf, waitingOffer, waysFormOf } from "../lib/courses.ts";
import { loadCourses, moveCourse, saveWays } from "../screens/staff/Courses.tsx";
import { addVideoLink, loadLesson, saveLesson } from "../screens/staff/LessonEditor.tsx";
import { addLesson, addModule, loadOutline } from "../screens/staff/Outline.tsx";
import type { Row, StaffPort } from "../staff/port.ts";
import { ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { codeFor, emptySchool, firstUnopenedGoes, joins, mails, newTab, stepOf, visitor, type EmptySchool, type Visitor } from "../testing/emptySchool.ts";
import { payOnDemo } from "../testing/pay.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["EMPTY_SCHOOL_PORT_BASE"] ?? 5421);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");
const str = (v: unknown) => String(v ?? "");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const EMAIL = "mira.lund@tessera-learners.dev";

describe.skipIf(why !== null)(`from an empty school to a certificate on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], n) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: EmptySchool;
      let owner: StaffPort;
      let course: Row;
      let mira: Visitor;
      let code: string;
      const tab = newTab();

      beforeAll(async () => {
        at = await emptySchool(engine, PORT_BASE + n * 4, `lp_empty_${engine}${SUFFIX}`, { setUp: false });
        owner = await at.port();
      }, 600_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("the school is set up, and the head makes the first course, prices it and publishes it", async () => {
        for (const table of ["settings", "people", "courses", "offers", "lessons"]) expect(await owner.rows(table), table).toEqual([]);
        const paid = { title: "Bread at home", kind: "recorded", way: "paid" } as const;
        for (const step of [1, 2, 3]) await stepOf(owner, step, paid);
        expect(await owner.rows("settings")).toMatchObject([{ school_name: "Quay School", sign_up: "anybody", minimum_age: 16 }]);

        const head = await (await at.staff("head")).port();
        const [first] = (await head.rows("courses")) as [Row];
        expect(first).toMatchObject({ title: "Bread at home", state: "draft" });
        const module = await addModule(head, await loadOutline(head, first["id"]), "The first loaf");
        const made: Row[] = [];
        for (const title of ["Flour and water", "Kneading", "Into the oven"]) made.push(await addLesson(head, await loadOutline(head, first["id"]), module["id"], title));
        const film = made[1]!["id"];
        await addVideoLink(head, await loadLesson(head, film), "https://youtu.be/dQw4w9WgXcQ", t);
        await saveLesson(head, await loadLesson(head, film), "Kneading", "", 1);
        const d = await loadCourses(head);
        await saveWays(head, d, first, { ...waysFormOf(first, offerOf(d.offers!, first), []), price: "49" }, t);
        await head.update("courses", first["id"], { certificate_on: true });
        await moveCourse(head, first, "published", waitingOffer(await head.rows("offers"), first));
        course = (await head.rows("courses"))[0]!;
        expect(course).toMatchObject({ state: "published", lessons: 3 });
        expect((await head.rows("offers")).map((o) => [Number(o["price"]), o["state"]])).toEqual([[49, "on_sale"]]);
      }, 300_000);

      it("a stranger finds it, and makes an account with their e-mail", async () => {
        // Test mode: what is bought from here on is a try, paid on the demo service.
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
        const shop = visitor(at, at.owner);
        expect((await shop.port.catalogue()).courses.map((c) => c.title)).toContain("Bread at home");
        mira = visitor(at, at.owner, tab);
        const after = (await mails(at.server)).length;
        await mira.port.makeAccount({ name: "Mira Lund", email: EMAIL, language: "en-US" });
        await mira.port.requestLink(EMAIL, "en-US");
        // Until the code is used the account is nobody's: no student to the school, and gone after a week.
        expect(await owner.rows("people")).toEqual([]);
        expect(await firstUnopenedGoes(at.owner)).not.toBeNull();
        expect(await mira.port.verifyCode(EMAIL, await codeFor(at.server, EMAIL, after))).toEqual({ ok: true });
        // Theirs now, and nothing takes it away.
        expect(await firstUnopenedGoes(at.owner)).toBeNull();
        expect(await owner.rows("people")).toMatchObject([{ name: "Mira Lund", email: EMAIL }]);
        await mira.port.confirmAge("adult");
        expect(await mira.port.me()).toMatchObject({ name: "Mira Lund", ageConfirmed: true, minor: false });
        // Nothing is open to them yet.
        expect(await mira.port.holdings()).toEqual([]);
        const [lesson] = (await owner.rows("lessons")) as [Row];
        await expect(mira.port.lesson(str(lesson["id"]))).rejects.toThrow();
      }, 240_000);

      it("they buy it, pay, and come back signed in to a course that is open", async () => {
        const [offer] = (await owner.rows("offers")) as [Row];
        const bought = await mira.port.enrol({ way: "buy", offerId: str(offer["id"]), parts: false, startNow: true, lang: "en-US" });
        if (bought.kind !== "page") throw new Error(`no pay page: ${JSON.stringify(bought)}`);
        expect(await mira.port.holdings(), "nothing opens before it is paid").toEqual([]);
        await payOnDemo(at.owner, bought.url);
        // Back from the payment page the tab loads anew.
        mira = visitor(at, at.owner, tab);
        expect(await mira.port.me()).toMatchObject({ name: "Mira Lund" });
        const held = await until(async () => (await mira.port.holdings()).find((h) => h.courseId === str(course["id"])), "the course opened", 60_000, 1_000);
        expect(held).toMatchObject({ way: "paid", state: "active" });
        // A browser that never signed in has nothing of it.
        expect(await visitor(at).port.me()).toBeNull();
      }, 240_000);

      it("they finish every lesson, and the certificate is there", async () => {
        const lessons = (await owner.rows("lessons")).sort((a, b) => Number(a["position"]) - Number(b["position"]));
        for (const l of lessons) {
          const read = await mira.port.lesson(str(l["id"]));
          if (read.finish === "watch") {
            await mira.port.markDone(read.id, true);
            expect((await mira.port.lesson(read.id)).done, "a film isn't finished by a click").toBe(false);
            for (let i = 0; i < 9 && !(await mira.port.addTime(read.id, 10)); i += 1) await wait(8_000);
          } else await mira.port.markDone(read.id, true);
          expect((await mira.port.lesson(read.id)).done, str(l["title"])).toBe(true);
        }
        const [made] = await until(async () => ((await mira.port.certificates()).length > 0 ? mira.port.certificates() : undefined), "the certificate", 60_000, 1_000);
        expect(made).toMatchObject({ title: "Bread at home", revoked: false });
        expect(await mira.port.certificates()).toHaveLength(1);
        code = made!.code ?? "";
      }, 300_000);

      it("somebody else checks its code; a made-up one is nobody's", async () => {
        const other = visitor(at);
        expect(await other.port.checkCertificate(code)).toMatchObject({ title: "Bread at home", initials: true });
        expect(await other.port.checkCertificate("CRT-AAAAAAAAAA")).toBeNull();
      }, 60_000);

      it("somebody under age can look and make an account, and buys nothing by themselves", async () => {
        const [offer] = (await owner.rows("offers")) as [Row];
        const before = (await owner.rows("purchases")).length;
        const teo = await joins(at, { name: "Teo Brandt", email: "teo.brandt@tessera-learners.dev" }, "minor", at.owner);
        await expect(teo.port.enrol({ way: "buy", offerId: str(offer["id"]), parts: false, startNow: true, lang: "en-US" })).rejects.toThrow();
        expect(await owner.rows("purchases")).toHaveLength(before);
        expect(await teo.port.holdings()).toEqual([]);
        // Nor a membership, which somebody of age can start.
        const table = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!;
        ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["link"] } }));
        const plan = await owner.create("membership_plans", { name: "Everything", price: 25, period: "month", period_count: 1, covers: "all", content_kind: "recorded", active: true });
        const start = async (who: Visitor) => who.client.memberships.start({ plan: str(plan["id"]), way: "link", legal: { version: String((await who.client.legal()).version), earlyStart: false } });
        await expect(start(teo)).rejects.toThrow();
        expect(await owner.rows("memberships")).toEqual([]);
        await start(mira);
        expect(await owner.rows("memberships")).toHaveLength(1);
      }, 180_000);
    });
  });
});
