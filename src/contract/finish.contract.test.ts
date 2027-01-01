/**
 * A LESSON FINISHED, A COURSE FINISHED, AND ITS CERTIFICATE, ON EVERY ENGINE.
 *
 * In a school that started empty. What a lesson is finished by (its film, its check, a tick); a course's number of
 * lessons, whoever adds, moves or deletes one; that finished stays finished; one certificate and one e-mail; and who may
 * give a certificate by hand.
 *
 * Runs where `contract.test.ts` runs; four ports an engine from `FINISH_PORT_BASE` (5401).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { ALL_COURSES, dueFor, issueByHand, loadCertificates, mayIssue } from "../screens/staff/Certificates.tsx";
import { addVideoLink, loadLesson, saveLesson } from "../screens/staff/LessonEditor.tsx";
import { addLesson, loadOutline } from "../screens/staff/Outline.tsx";
import type { Row, StaffPort } from "../staff/port.ts";
import { ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { emptySchool, joins, mails, publishedCourse, visitor, type EmptySchool, type Visitor } from "../testing/emptySchool.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["FINISH_PORT_BASE"] ?? 5401);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");
const str = (v: unknown) => String(v ?? "");
const num = (v: unknown) => Number(v ?? 0);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(why !== null)(`finishing a course on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], n) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: EmptySchool;
      let owner: StaffPort;
      let ada: Visitor;
      let course: Row;
      let lessons: Row[];
      const enrolment = async (who: string, courseId: unknown = course["id"]): Promise<Row> => {
        const person = (await owner.rows("people")).find((p) => p["name"] === who)!;
        return (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === str(person["id"]) && str(e["course_id"]) === str(courseId))!;
      };
      const counts = async (who = "Ada Stone", courseId: unknown = course["id"]) => {
        const e = await enrolment(who, courseId);
        return [num(e["lessons_done"]), num(e["lessons_of"]), num(e["complete"]), str(e["completed_at"]) !== ""];
      };
      const certificates = async (who: string) => {
        const person = (await owner.rows("people")).find((p) => p["name"] === who)!;
        return (await owner.rows("certificates")).filter((c) => str(c["person_id"]) === str(person["id"]));
      };

      beforeAll(async () => {
        at = await emptySchool(engine, PORT_BASE + n * 4, `lp_finish_${engine}${SUFFIX}`);
        owner = await at.port();
        ({ course, lessons } = await publishedCourse(owner, "English A1", ["Hello", "A film", "Goodbye"], { course: { free_signup: true, certificate_on: true } }));
        ada = await joins(at, { name: "Ada Stone", email: "ada@tessera-learners.dev" });
        expect(await ada.port.enrol({ way: "free", courseId: str(course["id"]) })).toMatchObject({ kind: "opened" });
      }, 600_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("a course counts its lessons, whoever adds, moves or deletes one", async () => {
        expect(await counts()).toEqual([0, 3, 0, false]);
        // The app's own button.
        const d = await loadOutline(owner, course["id"]);
        const fourth = await addLesson(owner, d, d.modules[0]!["id"], "Fourth");
        expect(await counts()).toEqual([0, 4, 0, false]);
        // Adminium's own page, and a file.
        const fifth = await owner.create("lessons", { course_id: course["id"], module_id: d.modules[0]!["id"], title: "Fifth", position: 5, kind: "text" });
        expect(await counts()).toEqual([0, 5, 0, false]);
        const sent = await owner.importFile("lessons", `course_id,module_id,title,position,kind\n${str(course["id"])},${str(d.modules[0]!["id"])},Sixth,6,text\n`, ["course_id", "module_id", "title", "position", "kind"].map((c) => ({ from: c, to: c })), { mode: "insert", run: true });
        expect(sent.done?.inserted, JSON.stringify(sent.issues)).toBe(1);
        expect(await counts()).toEqual([0, 6, 0, false]);
        // Another course takes it: both counts follow.
        const other = await owner.create("courses", { title: "English A2", kind: "recorded", state: "draft" });
        const sixth = (await owner.rows("lessons")).find((l) => l["title"] === "Sixth")!;
        const moved = await owner.update("lessons", sixth["id"], { course_id: other["id"], module_id: null }).then(() => true, () => false);
        expect(moved, "the owner's own screens don't move a lesson to another course").toBe(false);
        for (const l of [sixth, fifth, fourth]) await owner.remove("lessons", l["id"]);
        expect(await counts()).toEqual([0, 3, 0, false]);
        expect(num((await owner.rows("courses")).find((c) => c["id"] === course["id"])!["lessons"])).toBe(3);
      }, 180_000);

      it("a text is finished by a tick and taken back; a film is not, until it has a length and was watched", async () => {
        const [hello, film] = lessons as [Row, Row, Row];
        await ada.port.markDone(str(hello["id"]), true);
        expect(await counts()).toEqual([1, 3, 0, false]);
        await ada.port.markDone(str(hello["id"]), false);
        expect(await counts()).toEqual([0, 3, 0, false]);
        await ada.port.markDone(str(hello["id"]), true);
        // A film of another site, its length not known: a click finishes nothing.
        await addVideoLink(owner, await loadLesson(owner, film["id"]), "https://youtu.be/dQw4w9WgXcQ", t);
        expect(await ada.port.lesson(str(film["id"]))).toMatchObject({ finish: "watch", lacksLength: true, done: false });
        await ada.port.markDone(str(film["id"]), true);
        expect((await counts())[0]).toBe(1);
        expect(await ada.port.addTime(str(film["id"]), 30)).toBe(false);
        // The school says how long it is. What she has begun is read again when she opens it.
        await saveLesson(owner, await loadLesson(owner, film["id"]), "A film", "", 1);
        await ada.port.lesson(str(film["id"]));
        await until(async () => (num((await owner.rows("progress")).find((p) => str(p["lesson_id"]) === str(film["id"]))?.["minutes_now"]) === 1 ? true : undefined), "the film's length on her progress");
        // Said at once, it counts only the time that passed: 42 of a minute's 60 seconds.
        expect(await ada.port.addTime(str(film["id"]), 3_600)).toBe(false);
        expect((await counts())[0]).toBe(1);
        for (let i = 0; i < 8 && !(await ada.port.addTime(str(film["id"]), 10)); i += 1) await wait(8_000);
        expect(await ada.port.lesson(str(film["id"]))).toMatchObject({ done: true, ticked: false });
        expect(await counts()).toEqual([2, 3, 0, false]);
      }, 240_000);

      it("the last lesson brings one certificate and one e-mail; finished stays finished when a lesson is added", async () => {
        const before = (await mails(at.server)).length;
        const goodbye = lessons[2]!;
        await ada.port.markDone(str(goodbye["id"]), true);
        expect(await counts()).toEqual([3, 3, 1, true]);
        const [made] = await until(async () => ((await ada.port.certificates()).length > 0 ? ada.port.certificates() : undefined), "her certificate", 60_000, 1_000);
        expect(made).toMatchObject({ title: "English A1", revoked: false });
        const day = (await enrolment("Ada Stone"))["completed_at"];
        // Taken back and given again; a lesson more, and that one done too: no second certificate, and the day stays.
        await ada.port.markDone(str(goodbye["id"]), false);
        await ada.port.markDone(str(goodbye["id"]), true);
        const d = await loadOutline(owner, course["id"]);
        const more = await addLesson(owner, d, d.modules[0]!["id"], "One more");
        expect(await counts()).toEqual([3, 4, 0, true]);
        expect(await ada.port.holdings()).toMatchObject([{ lessonsDone: 3, lessonsOf: 4, finishedAt: expect.any(String) }]);
        await ada.port.markDone(str(more["id"]), true);
        expect((await enrolment("Ada Stone"))["completed_at"]).toEqual(day);
        await wait(5_000);
        expect(await certificates("Ada Stone")).toHaveLength(1);
        const letters = (await mails(at.server)).slice(before).filter((m) => m.to.some((to) => to.includes("ada@")));
        expect(letters.map((m) => m.subject)).toHaveLength(1);
        expect(letters[0]!.text).toContain(made!.code!);
        // Somebody else checks its code, with no account.
        expect(await visitor(at).port.checkCertificate(made!.code!)).toMatchObject({ title: "English A1" });
        // A deleted lesson takes its progress' share with it.
        await owner.remove("lessons", more["id"]);
        expect(await counts()).toEqual([3, 3, 1, true]);
      }, 240_000);

      it("a lesson with a check is finished by passing it, in a course that gives its certificate only by hand", async () => {
        const made = await publishedCourse(owner, "First aid", ["Read this", "The check"], { course: { free_signup: true, certificate_on: true, certificate_needs_check: true } });
        const check = made.lessons[1]!;
        const work = await owner.create("assignments", { course_id: made.course["id"], lesson_id: check["id"], kind: "quiz", title: "The check" });
        await owner.update("lessons", check["id"], { kind: "quiz", needs_check: true });
        await ada.port.enrol({ way: "free", courseId: str(made.course["id"]) });
        await ada.port.markDone(str(made.lessons[0]!["id"]), true);
        expect(await ada.port.lesson(str(check["id"]))).toMatchObject({ finish: "check", done: false });
        await ada.port.markDone(str(check["id"]), true);
        expect(await counts("Ada Stone", made.course["id"])).toEqual([1, 2, 0, false]);
        const e = await enrolment("Ada Stone", made.course["id"]);
        const attempt = async (n: number, passed: boolean) => owner.create("attempts", { assignment_id: work["id"], person_id: e["person_id"], n, state: "graded", score: passed ? 90 : 10, passed });
        await attempt(1, false);
        expect(await counts("Ada Stone", made.course["id"])).toEqual([1, 2, 0, false]);
        const good = await attempt(2, true);
        expect(await counts("Ada Stone", made.course["id"])).toEqual([2, 2, 1, true]);
        // A voided attempt finished nothing; passed again, it is.
        await owner.update("attempts", good["id"], { state: "void" });
        expect((await counts("Ada Stone", made.course["id"]))[0]).toBe(1);
        await attempt(3, true);
        // No certificate comes by itself: the school gives it.
        await wait(4_000);
        expect(await certificates("Ada Stone")).toHaveLength(1);
        const d = await loadCertificates(owner);
        const due = dueFor(d, owner.me(), ALL_COURSES).filter((x) => x.finished);
        expect(due.map((x) => [x.student, x.course])).toEqual([["Ada Stone", "First aid"]]);
        await issueByHand(owner, due[0]!);
        await until(async () => ((await certificates("Ada Stone")).length === 2 ? true : undefined), "the certificate given by hand", 60_000, 1_000);
        const given = (await certificates("Ada Stone")).find((c) => c["title"] === "First aid")!;
        expect(str(given["issued_by"])).not.toBe("");
        // Once more changes nothing.
        await issueByHand(owner, due[0]!);
        await wait(3_000);
        expect(await certificates("Ada Stone")).toHaveLength(2);
      }, 300_000);

      it("a teacher gives a certificate in their own course and in no other; the office and the learner give none", async () => {
        const teacher = await at.staff("teacher");
        const port = await teacher.port();
        const own = await publishedCourse(owner, "Pottery", ["Clay"], { course: { free_signup: true, certificate_on: true } });
        const email = str(ok(await teacher.caller.get<{ user: { email: string; id: string } }>("/api/v1/auth/me")).user.email);
        const users = ok(await at.owner.get<{ users: { id: string; email: string }[] }>("/api/v1/users")).users;
        const person = await owner.create("staff", { name: "Tess Hill", email, user_id: users.find((u) => u.email === email)!.id, role: "teacher" });
        await owner.create("course_staff", { course_id: own.course["id"], staff_id: person["id"], role: "teacher" });
        const ben = await joins(at, { name: "Ben Dale", email: "ben@tessera-learners.dev" });
        for (const c of [own.course, course]) await ben.port.enrol({ way: "free", courseId: str(c["id"]) });
        const mine = await enrolment("Ben Dale", own.course["id"]);
        const theirs = await enrolment("Ben Dale");
        // The learner's own hand, and the office's.
        expect(await ben.client.update("enrolments", str(mine["id"]), { certify_asked: true }).then(() => "allowed", () => "refused")).toBe("refused");
        const office = await (await at.staff("office")).port();
        expect(mayIssue(office.me())).toBe(false);
        expect(await office.update("enrolments", mine["id"], { certify_asked: true }).then(() => "allowed", () => "refused")).toBe("refused");
        // The teacher: their own course, and nothing else of the enrolment.
        expect(await port.update("enrolments", theirs["id"], { certify_asked: true }).then(() => "allowed", () => "refused")).toBe("refused");
        expect(await port.update("enrolments", mine["id"], { state: "ended" }).then(() => "allowed", () => "refused")).toBe("refused");
        expect(await port.create("certificates", { person_id: mine["person_id"], course_id: course["id"], title: "English A1", issued_on: "2026-01-01" }).then(() => "allowed", () => "refused")).toBe("refused");
        await issueByHand(port, { enrolment: mine });
        const made = await until(async () => (await certificates("Ben Dale"))[0], "the teacher's certificate", 60_000, 1_000);
        expect(made).toMatchObject({ title: "Pottery" });
        expect(str(made["issued_by"])).not.toBe("");
        await wait(2_000);
        expect(await certificates("Ben Dale")).toHaveLength(1);
      }, 300_000);

      it("a course that gives no certificate is finished all the same, and nobody is e-mailed", async () => {
        const made = await publishedCourse(owner, "Chess", ["Openings"], { course: { free_signup: true, certificate_on: false } });
        const before = (await mails(at.server)).length;
        await ada.port.enrol({ way: "free", courseId: str(made.course["id"]) });
        await ada.port.markDone(str(made.lessons[0]!["id"]), true);
        expect(await counts("Ada Stone", made.course["id"])).toEqual([1, 1, 1, true]);
        await wait(4_000);
        expect((await certificates("Ada Stone")).map((c) => c["title"])).not.toContain("Chess");
        expect((await mails(at.server)).slice(before).filter((m) => /certificate/i.test(m.subject))).toEqual([]);
      }, 120_000);
    });
  });
});
