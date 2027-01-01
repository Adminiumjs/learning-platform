/**
 * A SCHOOL ON 0.2.8, UPDATED IN PLACE, ON EVERY ENGINE.
 *
 * With its sample beside rows of its own: learners the office enrolled, who finished a course while nothing counted its
 * lessons. The update writes to nobody, changes no share of a month, gives no certificate and opens no door by itself:
 * it counts, and lists who finished for somebody to give them theirs.
 *
 * Runs where `contract.test.ts` runs; four ports an engine from `FROM_028_PORT_BASE` (5441).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { enrol, loadAdmissions } from "../screens/staff/Admissions.tsx";
import { ALL_COURSES, dueFor, issueByHand, loadCertificates } from "../screens/staff/Certificates.tsx";
import type { Row, StaffPort } from "../staff/port.ts";
import { appBundle, ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { codeFor, firstUnopenedGoes, mails, visitor, type Visitor } from "../testing/emptySchool.ts";
import { releasedApp } from "../testing/released.ts";
import { installTessera, KEY, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["FROM_028_PORT_BASE"] ?? 5441);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const FROM = "0.2.8";
const t = translator("en-US");
const str = (v: unknown) => String(v ?? "");
const num = (v: unknown) => Number(v ?? 0);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** What a share of a month, a sale or an e-mail is made of. */
const MONEY = ["member_months", "course_months", "purchases", "memberships"];

describe.skipIf(why !== null)(`a school updated from 0.2.8 on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], n) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let owner: StaffPort;
      let course: Row;
      let klass: Row;
      let lessons: Row[];
      let ticked: Row;
      let steps: Row[];
      let seatOf: Row;
      const before: Record<string, Row[]> = {};
      let mailed = 0;
      const own: Record<string, Row> = {};
      const enrolmentOf = async (who: string) => (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === str(own[who]!["id"]) && str(e["course_id"]) === str(course["id"]))!;
      const comparable = (rows: Row[], columns: string[]) => rows.map((r) => columns.map((c) => str(r[c]))).sort((a, b) => a.join().localeCompare(b.join()));

      /** A learner on the school's page, signed in with the mailed code. */
      const learner = async (email: string): Promise<Visitor> => {
        ok(await at.owner.put("/api/v1/settings/email", { publicOrigin: at.server.base }));
        const key = ok(await at.owner.get<{ publishableKey: string }>(`/apps/${KEY}/customer/surface-config.json`)).publishableKey;
        const page = visitor({ server: at.server, key });
        const after = (await mails(at.server)).length;
        await page.port.requestLink(email, "en-US");
        expect(await page.port.verifyCode(email, await codeFor(at.server, email, after))).toEqual({ ok: true });
        return page;
      };

      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE + n * 4, `lp_from028_${engine}${SUFFIX}`, { app: await releasedApp(FROM) });
        owner = await at.port("owner");
        course = await owner.create("courses", { title: "Sourdough", kind: "recorded", state: "draft", certificate_on: true });
        const module = await owner.create("modules", { course_id: course["id"], title: "One", position: 1 });
        lessons = [];
        for (const [i, title] of ["Flour", "Water", "Oven"].entries()) lessons.push(await owner.create("lessons", { course_id: course["id"], module_id: module["id"], title, position: i + 1, kind: "text", minutes: 1 }));
        await owner.update("courses", course["id"], { state: "published" });
        klass = await owner.create("classes", { name: "Bakers", course_id: course["id"], state: "planned" });
        for (const [who, done] of [["Nora Kay", 3], ["Paul Reed", 2]] as const) {
          const made = await enrol(owner, await loadAdmissions(owner), { personId: null, name: who, email: `${who.toLowerCase().replace(" ", ".")}@tessera-learners.dev`, classId: str(klass["id"]), paid: "none", amount: "" }, t);
          own[who] = made.person;
          // Nora's comes with a membership: the lessons she watches are her month's.
          if (who === "Nora Kay") await owner.update("enrolments", (await enrolmentOf(who))["id"], { way: "membership" });
          for (const l of lessons.slice(0, done)) await owner.create("progress", { person_id: made.person["id"], lesson_id: l["id"], seconds: 60 });
        }
        // Ticked while nothing kept the day of it: all of it, and the first of two lessons, the second waiting for the first.
        ticked = await owner.create("courses", { title: "Ticked", kind: "recorded", state: "draft", certificate_on: true });
        const one = await owner.create("modules", { course_id: ticked["id"], title: "One", position: 1 });
        steps = [];
        for (const [i, title] of ["A", "B"].entries()) steps.push(await owner.create("lessons", { course_id: ticked["id"], module_id: one["id"], title, position: i + 1, kind: "text" }));
        await owner.create("lesson_prerequisites", { course_id: ticked["id"], lesson_id: steps[1]!["id"], needs_lesson_id: steps[0]!["id"] });
        await owner.update("courses", ticked["id"], { state: "published" });
        const tickers = await owner.create("classes", { name: "Tickers", course_id: ticked["id"], state: "planned" });
        for (const [who, done] of [["Tom Both", 2], ["Pia One", 1]] as const) {
          const made = await enrol(owner, await loadAdmissions(owner), { personId: null, name: who, email: `${who.toLowerCase().replace(" ", ".")}@tessera-learners.dev`, classId: str(tickers["id"]), paid: "none", amount: "" }, t);
          own[who] = made.person;
          const of = (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === str(made.person["id"]))!;
          await owner.update("enrolments", of["id"], { class_id: null, way: "free" });
          for (const l of steps.slice(0, done)) await owner.create("progress", { person_id: made.person["id"], lesson_id: l["id"], marked_done_at: new Date(Date.now() - 86_400_000).toISOString() });
        }
        // A company's seat, its invitation sent and not taken: its link carries no code yet.
        const seat = await owner.create("seats", { company: "Old Ltd", buyer_id: own["Nora Kay"]!["id"], offer_id: (await owner.rows("offers"))[0]!["id"], count: 2 });
        await owner.update("seats", seat["id"], { state: "open" });
        seatOf = await owner.create("seat_holders", { seat_id: seat["id"], email: "old.seat@tessera-learners.dev", invited_at: new Date().toISOString() });
        const invited = async () => (await mails(at.server)).filter((m) => m.to.some((to) => /nora\.kay|paul\.reed|tom\.both|pia\.one|old\.seat/.test(to))).length;
        await until(async () => ((await invited()) >= 5 ? true : undefined), "their invitations", 180_000, 2_000);
        await until(async () => ((await owner.rows("course_months")).length > 0 ? true : undefined), "the member's month", 60_000, 1_000);
        await wait(5_000);
        for (const table of [...MONEY, "outbox", "certificates", "settings", "progress", "people"]) before[table] = await owner.rows(table);
        mailed = (await mails(at.server)).length;

        // Before its version is raised this build goes in as the next one.
        const built = appBundle();
        const next = built.version === FROM ? appBundle({ version: "0.2.9" }) : built;
        expect([200, 201]).toContain((await at.owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(next.integrity)}`, next.buffer)).status);
        const updated = await at.owner.post(`/api/v1/apps/${KEY}/update`, { publicWider: true, publicAccess: true });
        expect(updated.status, JSON.stringify(updated.body).slice(0, 2_000)).toBe(200);
        owner = await at.port("owner");
        // Long enough for a rule or an e-mail that shouldn't come.
        await wait(20_000);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("writes to nobody, and gives no certificate by itself", async () => {
        expect((await mails(at.server)).slice(mailed).map((m) => [m.subject, m.to.join()])).toEqual([]);
        expect((await owner.rows("outbox")).map((m) => str(m["id"])).sort()).toEqual(before["outbox"]!.map((m) => str(m["id"])).sort());
        expect((await owner.rows("certificates")).map((c) => str(c["id"])).sort()).toEqual(before["certificates"]!.map((c) => str(c["id"])).sort());
      }, 60_000);

      it("changes no share of a month, and no sale", async () => {
        expect(before["course_months"]!.length, "a member's month").toBeGreaterThan(0);
        for (const table of MONEY) {
          const columns = Object.keys(before[table]![0] ?? {});
          expect(comparable(await owner.rows(table), columns), table).toEqual(comparable(before[table]!, columns));
        }
      }, 60_000);

      it("opens no door by itself, and nobody who was there waits to be removed", async () => {
        const [settings] = (await owner.rows("settings")) as [Row];
        expect(settings["sign_up"]).toBe("school");
        ok(await at.owner.put("/api/v1/public-api", { enabled: true }));
        const key = ok(await at.owner.get<{ publishableKey: string }>(`/apps/${KEY}/customer/surface-config.json`)).publishableKey;
        await expect(visitor({ server: at.server, key }).port.makeAccount({ name: "Ada Stone", email: "ada@tessera-learners.dev", language: "en-US" })).rejects.toThrow();
        expect((await owner.rows("people")).map((p) => str(p["id"])).sort()).toEqual(before["people"]!.map((p) => str(p["id"])).sort());
        expect(await firstUnopenedGoes(at.owner)).toBeNull();
        expect(await owner.unopened("ada@tessera-learners.dev")).toBeNull();
      }, 120_000);

      it("counts every course's lessons, and what was finished stays finished", async () => {
        const all = await owner.rows("lessons");
        for (const c of await owner.rows("courses")) expect(num(c["lessons"]), str(c["title"])).toBe(all.filter((l) => str(l["course_id"]) === str(c["id"])).length);
        const now = new Map((await owner.rows("progress")).map((p) => [str(p["id"]), p]));
        for (const p of before["progress"]!) expect(str(now.get(str(p["id"]))!["completed_at"]), `progress ${str(p["id"])}`).toBe(str(p["completed_at"]));
        const nora = await enrolmentOf("Nora Kay");
        const paul = await enrolmentOf("Paul Reed");
        expect([num(nora["lessons_done"]), num(nora["lessons_of"]), num(nora["complete"])]).toEqual([3, 3, 1]);
        expect([num(paul["lessons_done"]), num(paul["lessons_of"]), num(paul["complete"])]).toEqual([2, 3, 0]);
      }, 60_000);

      it("lists who finished without a certificate; the head gives it with one button, once", async () => {
        const head = await at.port("head");
        const d = await loadCertificates(head);
        const due = dueFor(d, head.me(), ALL_COURSES).filter((x) => x.course === "Sourdough" && x.finished);
        expect(due.map((x) => x.student)).toEqual(["Nora Kay"]);
        const mark = (await mails(at.server)).length;
        await issueByHand(head, due[0]!);
        const made = async () => (await owner.rows("certificates")).filter((c) => str(c["person_id"]) === str(own["Nora Kay"]!["id"]));
        await until(async () => ((await made()).length > 0 ? true : undefined), "her certificate", 150_000, 1_000);
        await until(async () => ((await mails(at.server)).length > mark ? true : undefined), "its e-mail", 60_000, 1_000);
        await wait(3_000);
        expect(await made()).toHaveLength(1);
        expect((await mails(at.server)).slice(mark).map((m) => m.to.join())).toEqual([expect.stringContaining("nora.kay@")]);
      }, 240_000);

      it("goes on by itself from here: the last lesson finished brings the certificate, and who is added is invited once", async () => {
        // By himself, not with a class that hasn't begun.
        await owner.update("enrolments", (await enrolmentOf("Paul Reed"))["id"], { class_id: null, way: "free" });
        const paul = await learner("paul.reed@tessera-learners.dev");
        await until(async () => ((await paul.port.lesson(str(lessons[2]!["id"])).catch(() => null)) !== null ? true : undefined), "his last lesson", 60_000, 1_000);
        await paul.port.markDone(str(lessons[2]!["id"]), true);
        await until(async () => ((await owner.rows("certificates")).some((c) => str(c["person_id"]) === str(own["Paul Reed"]!["id"])) ? true : undefined), "his certificate", 200_000, 1_000);
        const mark = (await mails(at.server)).length;
        const office = await at.port("office");
        await enrol(office, await loadAdmissions(office), { personId: null, name: "Iris Bell", email: "iris.bell@tessera-learners.dev", classId: str(klass["id"]), paid: "none", amount: "" }, t);
        const invites = async () => (await mails(at.server)).slice(mark).filter((m) => m.to.some((to) => to.includes("iris.bell@")));
        await until(async () => ((await invites()).length > 0 ? true : undefined), "the invitation");
        await wait(3_000);
        expect(await invites()).toHaveLength(1);
      }, 420_000);

      it("a lesson added and deleted after the update sends no certificate to who had finished before it", async () => {
        const mark = (await mails(at.server)).length;
        const more = await owner.create("lessons", { course_id: ticked["id"], module_id: steps[0]!["module_id"], title: "Draft", position: 9, kind: "text" });
        await owner.remove("lessons", more["id"]);
        await wait(80_000);
        expect((await owner.rows("certificates")).filter((c) => str(c["course_id"]) === str(ticked["id"]))).toEqual([]);
        expect((await mails(at.server)).slice(mark).map((m) => [m.to.join(), m.subject])).toEqual([]);
        expect(dueFor(await loadCertificates(owner), owner.me(), ALL_COURSES).filter((x) => x.course === "Ticked" && x.finished).map((x) => x.student)).toEqual(["Tom Both"]);
      }, 200_000);

      it("who had ticked a lesson before its day was kept opens the next one, by reading theirs again", async () => {
        const pia = await learner("pia.one@tessera-learners.dev");
        expect(await pia.port.me()).toMatchObject({ name: "Pia One" });
        const theirs = async () => (await owner.rows("progress")).filter((p) => str(p["person_id"]) === str(own["Pia One"]!["id"]));
        expect((await theirs()).map((p) => [num(p["done"]), p["completed_at"] ?? null])).toEqual([[1, null]]);
        expect(await pia.port.lesson(str(steps[0]!["id"]))).toMatchObject({ done: true });
        const next = await until(async () => pia.port.lesson(str(steps[1]!["id"])).catch(() => undefined), "her second lesson", 60_000, 1_000);
        expect(next).toMatchObject({ title: "B", done: false });
        expect(await theirs()).toMatchObject([{ done: 1, done_before: true }]);
        // Finished today by herself, the course brings its certificate.
        await pia.port.markDone(str(steps[1]!["id"]), true);
        await until(async () => ((await pia.port.certificates()).some((c) => c.title === "Ticked") ? true : undefined), "her certificate", 60_000, 1_000);
      }, 240_000);

      it("an invitation to a seat from before the update makes nobody an account; who has one by its address takes the seat with it", async () => {
        const key = ok(await at.owner.get<{ publishableKey: string }>(`/apps/${KEY}/customer/surface-config.json`)).publishableKey;
        const email = "old.seat@tessera-learners.dev";
        for (const seat of [undefined, "", "AAAAAAAAAAAAAAAA", str(seatOf["id"])]) await expect(visitor({ server: at.server, key }).port.makeAccount({ name: "Old Seat", email, language: "en-US", ...(seat === undefined ? {} : { seat }) }), String(seat)).rejects.toThrow();
        expect(await owner.unopened(email)).toBeNull();
        await owner.create("people", { name: "Old Seat", email, state: "invited" });
        const holder = visitor({ server: at.server, key });
        const after = (await mails(at.server)).length;
        await holder.port.requestLink(email, "en-US");
        expect(await holder.port.verifyCode(email, await codeFor(at.server, email, after))).toEqual({ ok: true });
        await holder.port.confirmAge("adult");
        expect(await holder.port.takeSeat(str(seatOf["id"]))).toBe(true);
      }, 240_000);
    });
  });
});
