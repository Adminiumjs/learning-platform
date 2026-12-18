/**
 * THE TEACHERS' CONTENT SCREENS ON A BUILT ADMINIUM, ON EVERY ENGINE (plan 92 T15a: E1–E5, E7).
 *
 * The Tessera install the staff contracts share (`testing/staffInstall.ts`): the teacher signs in as Daniel Okafor, the
 * assistant as Leonor Dias. Each screen's slice adds its writes here, made AS THE ROLE THAT MAKES THEM through the
 * screen's own functions and port; each refusal is checked as the role that may not.
 *
 * Runs where `contract.test.ts` runs; four ports from `CONTENT_PORT_BASE` (5051).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { waysFormOf } from "../lib/courses.ts";
import { moduleRelease, outlineOf } from "../lib/outline.ts";
import { scopesFor, todayFor } from "../lib/today.ts";
import { addModule, addPrerequisite, loadOutline, reorder, setDrip, setRelease } from "../screens/staff/Outline.tsx";
import { addVideoLink, loadLesson, saveLesson, saveWork, setKind, uploadMedia } from "../screens/staff/LessonEditor.tsx";
import { loadQuiz, openNow, saveQuiz, setExtraTime } from "../screens/staff/QuizSettings.tsx";
import { extraTimeOf, isLocked } from "../lib/quiz.ts";
import { attendanceOf, codeOf } from "../lib/live.ts";
import { loadLive, mark, newCode, openQuizNow, shareNow } from "../screens/staff/LiveClass.tsx";
import { copyCourse, coursesFor, loadCourses, moveCourse, newCourse, saveDetails, saveWays } from "../screens/staff/Courses.tsx";
import { loadToday } from "../screens/staff/Today.tsx";
import { ENGINES, missing, serverVersion } from "../testing/contract-harness.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CONTENT_PORT_BASE"] ?? 5051);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ALL = { kind: "all" } as const;
const t = translator("en-US");

describe.skipIf(why !== null)(`the content screens on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_content_${engine}${SUFFIX}`);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      describe("E1 today", () => {
        it("the teacher: their own courses' needs, by name, through Adminium's cut", async () => {
          const port = await at.port("teacher");
          const me = port.me();
          const d = await loadToday(port);
          // Adminium gives a teacher their own courses alone: B1 Evenings and Teen B1 (the install lists Daniel there).
          expect(d.courses.map((c) => c["title"]).sort()).toEqual(["B1 Evenings — Term 1", "Business English Emails", "Meetings in English", "Teen B1 — 2026/27"]);
          expect(scopesFor(d, me).map((s) => s.label)).toEqual(expect.arrayContaining(["B1 Evenings — Term 1", "Teen B1 — 2026/27"]));
          const v = todayFor(d, me, ALL, port.today(), new Date().toISOString(), port.zone());
          expect(v.needs.find((n) => n.kind === "questions")).toMatchObject({ count: 3, names: ["Mei Lin", "Kenji Sato", "Tiago Almeida"] });
          expect(v.needs.find((n) => n.kind === "extensions")).toMatchObject({ count: 1, first: { name: "Chiara Bianchi" } });
          expect(v.needs.find((n) => n.kind === "grade")).toMatchObject({ count: 5, first: { name: "Tiago Almeida" } });
        });
        it("the assistant: B1 Evenings only, and never the reports or extensions", async () => {
          const port = await at.port("assistant");
          expect(port.me().role).toBe("assistant");
          await expect(port.rows("reports")).rejects.toThrow();
          const d = await loadToday(port);
          expect(d.classes.map((c) => c["name"])).toEqual(["B1 Evenings"]);
          const v = todayFor(d, port.me(), ALL, port.today(), new Date().toISOString(), port.zone());
          expect(v.needs.map((n) => n.kind)).toEqual(["grade", "questions"]);
        });
        it("the instructor reads no names (D50)", async () => {
          const port = await at.port("instructor");
          await expect(port.rows("people")).rejects.toThrow();
          const d = await loadToday(port);
          expect(d.people).toEqual([]);
        });
      });

      describe("E3 outline", () => {
        it("the teacher adds a module, reorders lessons, releases Unit 5 to the class, adds a prerequisite, sets the drip", async () => {
          const teacher = await at.port("teacher");
          const b1 = (await teacher.rows("courses")).find((c) => c["title"] === "B1 Evenings — Term 1")!;
          let d = await loadOutline(teacher, b1["id"]);
          expect(d.classes.map((c) => c["name"])).toEqual(["B1 Evenings"]);
          const m = await addModule(teacher, d, `Unit 11 ${engine}`);
          expect(m).toMatchObject({ course_id: b1["id"], position: 11 });
          d = await loadOutline(teacher, b1["id"]);
          const unit4 = outlineOf(d)[3]!.lessons;
          await reorder(teacher, "lessons", unit4, unit4[2]!["id"], unit4[0]!["id"]);
          d = await loadOutline(teacher, b1["id"]);
          expect(outlineOf(d)[3]!.lessons.map((l) => l["title"])).toEqual(["Complaints", "Polite requests", "Making polite requests"]);
          const classId = String(d.classes[0]!["id"]);
          const unit5 = outlineOf(d)[4]!.lessons;
          await setRelease(teacher, d, unit5, classId, "2030-01-10T18:00:00.000Z");
          d = await loadOutline(teacher, b1["id"]);
          expect(moduleRelease(d, outlineOf(d)[4]!.lessons, classId, new Date().toISOString())).toEqual({ kind: "opens", at: "2030-01-10T18:00:00.000Z" });
          const opinions = d.lessons.find((l) => l["title"] === "Opinions")!;
          expect(await addPrerequisite(teacher, d, unit5[0]!["id"], opinions["id"], t)).toMatchObject({ needs_lesson_id: opinions["id"] });
          await setDrip(teacher, d.course, 7);
          expect((await teacher.rows("courses")).find((c) => c["id"] === b1["id"])).toMatchObject({ drip_days: 7 });
          await setDrip(teacher, d.course, null);
        });
        it("the assistant reads it and changes nothing; the instructor releases nothing to a class; nobody reaches another's course", async () => {
          const assistant = await at.port("assistant");
          const b1 = (await assistant.rows("courses")).find((c) => c["title"] === "B1 Evenings — Term 1")!;
          const d = await loadOutline(assistant, b1["id"]);
          expect(d.lessons.length).toBeGreaterThan(20);
          await expect(addModule(assistant, d, "Mine")).rejects.toThrow();
          await expect(assistant.create("class_releases", { class_id: d.classes[0]!["id"], lesson_id: d.lessons[0]!["id"], opens_at: "2030-01-01T00:00:00.000Z" })).rejects.toThrow();
          const instructor = await at.port("instructor");
          await expect(instructor.create("class_releases", { class_id: d.classes[0]!["id"], lesson_id: d.lessons[0]!["id"], opens_at: "2030-01-01T00:00:00.000Z" })).rejects.toThrow();
          // Daniel teaches no Spanish Starter: Adminium gives him none of its rows.
          const teacher = await at.port("teacher");
          expect((await teacher.rows("courses")).some((c) => c["title"] === "Spanish Starter")).toBe(false);
          const spanish = (await (await at.port("owner")).rows("courses")).find((c) => c["title"] === "Spanish Starter")!;
          await expect(teacher.create("modules", { course_id: spanish["id"], title: "Not mine", position: 9 })).rejects.toThrow();
        });
      });

      describe("E4 lesson editor", () => {
        it("the teacher saves a lesson's text cleaned, links a film, uploads WebVTT captions, makes it an assignment, a quiz, plain", async () => {
          const teacher = await at.port("teacher");
          const lessonRow = (await teacher.rows("lessons")).find((l) => l["title"] === "Making polite requests")!;
          let d = await loadLesson(teacher, lessonRow["id"]);
          const saved = await saveLesson(teacher, d, "Making polite requests", "## Softer requests\n\n<b>Could you</b> [x](javascript:alert(1))");
          expect(saved.removed).toBe(3);
          expect(String(saved.row["body"])).toBe("## Softer requests\n\nCould you x");
          await addVideoLink(teacher, d, "https://vimeo.com/76979871", t);
          d = await loadLesson(teacher, lessonRow["id"]);
          expect(d.media.find((m) => m["kind"] === "video_link")).toMatchObject({ link: "https://player.vimeo.com/video/76979871" });
          const cap = await uploadMedia(teacher, d, new Blob(["WEBVTT\n\n00:00.000 --> 00:01.000\nHello"], { type: "text/vtt" }), "captions-en.vtt", "captions", t, "en");
          expect(cap).toMatchObject({ kind: "captions", captions_language: "en" });
          expect(String(cap["file"])).not.toBe("");
          const other = (await teacher.rows("lessons")).find((l) => l["course_id"] === lessonRow["course_id"] && l["title"] === "Lesson 13")!;
          d = await loadLesson(teacher, other["id"]);
          await setKind(teacher, d, "work", t);
          d = await loadLesson(teacher, other["id"]);
          expect(d.assignment).toMatchObject({ kind: "work", lesson_id: other["id"] });
          expect(d.lesson["kind"]).toBe("assignment");
          await saveWork(teacher, d.assignment!, { instructions: "An agenda for Friday.", due: "2030-01-15T23:59", points: "20", late: false }, teacher.zone(), t);
          await setKind(teacher, await loadLesson(teacher, other["id"]), "quiz", t);
          expect((await loadLesson(teacher, other["id"])).assignment).toMatchObject({ kind: "quiz", points: 20 });
          await setKind(teacher, await loadLesson(teacher, other["id"]), "plain", t);
          expect((await loadLesson(teacher, other["id"])).assignment).toBeNull();
        });
        it("the assistant is refused every write; the instructor edits their own course's lesson only", async () => {
          const assistant = await at.port("assistant");
          const polite = (await assistant.rows("lessons")).find((l) => l["title"] === "Making polite requests")!;
          const d = await loadLesson(assistant, polite["id"]);
          await expect(saveLesson(assistant, d, "Mine", "")).rejects.toThrow();
          await expect(addVideoLink(assistant, d, "https://vimeo.com/76979871", t)).rejects.toThrow();
          await expect(setKind(assistant, d, "work", t)).rejects.toThrow();
          // The instructor signs in as Kofi Mensah (Pronunciation Lab).
          const owner = await at.port("owner");
          const kofi = (await owner.rows("staff")).find((s) => s["name"] === "Kofi Mensah")!;
          const instructor = await at.port("instructor");
          await owner.update("staff", kofi["id"], { user_id: instructor.me().id });
          const mine = await instructor.rows("lessons");
          expect(mine.length).toBeGreaterThan(0);
          expect(mine.some((l) => l["course_id"] === polite["course_id"])).toBe(false);
          // Their course is published: its lessons are the school's until the head reopens it (D50, T19b A6).
          const first = await loadLesson(instructor, mine[0]!["id"]);
          await expect(saveLesson(instructor, first, String(first.lesson["title"]), "Say each sound twice.")).rejects.toThrow();
          const head = await at.port("head");
          const lab = (await head.rows("courses")).find((c) => c["id"] === first.lesson["course_id"])!;
          await moveCourse(head, lab, "review");
          const reopened = await loadLesson(instructor, mine[0]!["id"]);
          expect((await saveLesson(instructor, reopened, String(reopened.lesson["title"]), "Say each sound twice.")).row).toMatchObject({ body: "Say each sound twice." });
          await moveCourse(head, lab, "published");
          await expect(instructor.update("lessons", mine[0]!["id"], { body: "After approval" })).rejects.toThrow();
          await expect(instructor.update("lessons", polite["id"], { body: "Not mine" })).rejects.toThrow();
        });
      });

      describe("E5 quiz", () => {
        it("the teacher saves Unit 4 check's settings, opens it now, gives a student extra time and takes it away", async () => {
          const teacher = await at.port("teacher");
          const quiz = (await teacher.rows("assignments")).find((a) => a["title"] === "Unit 4 check")!;
          let d = await loadQuiz(teacher, quiz["id"]);
          expect(isLocked(d.assignment, d.attempts)).toBe(true);
          expect(await saveQuiz(teacher, d.assignment, { attempts: "3", minutes: "25", opens: "2030-01-08T20:30", closes: "2030-01-18T23:59", reveal: "after_hand_in" }, t)).toMatchObject({ attempts: 3, minutes: 25, reveal: "after_hand_in" });
          // Whole seconds: MySQL keeps no milliseconds.
          const now = new Date(Math.floor(Date.now() / 1000) * 1000).toISOString();
          await openNow(teacher, d.assignment, now);
          d = await loadQuiz(teacher, quiz["id"]);
          expect(new Date(String(d.assignment["opened_live_at"])).toISOString()).toBe(now);
          const member = d.members[0]!;
          await setExtraTime(teacher, member, 25);
          d = await loadQuiz(teacher, quiz["id"]);
          expect(extraTimeOf(d.members, d.classes, d.people).map((x) => x.percent)).toEqual([25]);
          await setExtraTime(teacher, member, 0);
          // Extra time is all a teacher writes on a class place: leaving the class is the office's.
          await expect(teacher.update("class_members", member["id"], { left_on: "2030-01-01" })).rejects.toThrow();
        });
        it("the assistant may change none of it; the teacher no quiz of another's course", async () => {
          const assistant = await at.port("assistant");
          const quiz = (await assistant.rows("assignments")).find((a) => a["title"] === "Unit 4 check")!;
          const d = await loadQuiz(assistant, quiz["id"]);
          await expect(saveQuiz(assistant, d.assignment, { attempts: "9", minutes: "", opens: "", closes: "", reveal: "never" }, t)).rejects.toThrow();
          await expect(openNow(assistant, d.assignment, new Date().toISOString())).rejects.toThrow();
          await expect(setExtraTime(assistant, d.members[0]!, 50)).rejects.toThrow();
          const owner = await at.port("owner");
          const vocab = (await owner.rows("assignments")).find((a) => a["title"] === "Vocabulary 3");
          if (vocab !== undefined) {
            const teacher = await at.port("teacher");
            const theirs = (await teacher.rows("assignments")).some((a) => a["id"] === vocab["id"]);
            // Teen B1 is Daniel's in this install too (`staffInstall.ts`); a quiz of a course not his is refused.
            if (!theirs) await expect(teacher.update("assignments", vocab["id"], { attempts: 5 })).rejects.toThrow();
          }
          const spanish = (await owner.rows("courses")).find((c) => c["title"] === "Spanish Starter")!;
          const made = await owner.create("assignments", { course_id: spanish["id"], kind: "quiz", title: `Not Daniel's ${engine}`, attempts: 1, reveal: "after_close", locked: false, late_allowed: false });
          await expect((await at.port("teacher")).update("assignments", made["id"], { attempts: 5 })).rejects.toThrow();
        });
      });

      describe("E7 live class", () => {
        const sessionOf = async (who: "teacher" | "assistant", n: number) => {
          const port = await at.port(who);
          const b1 = (await port.rows("classes")).find((c) => c["name"] === "B1 Evenings")!;
          return { port, session: (await port.rows("sessions")).find((s) => s["class_id"] === b1["id"] && s["n"] === n)! };
        };
        it("the teacher shows a code Adminium makes, marks two students, opens a quiz and shares a lesson now", async () => {
          const { port, session } = await sessionOf("teacher", 10);
          const before = String(session["code"] ?? "");
          const now = new Date(Math.floor(Date.now() / 1000) * 1000).toISOString();
          await newCode(port, session, now);
          let d = await loadLive(port, session["id"]);
          expect(String(d.session["code"])).toMatch(/^[A-Z0-9]{6}$/);
          expect(String(d.session["code"])).not.toBe(before);
          expect(codeOf(d.session, new Date(Date.parse(now) + 60_000).toISOString())).toMatchObject({ code: d.session["code"] });
          expect(d.session["state"]).toBe("live");
          const day = String(d.session["starts_at"]).slice(0, 10);
          const [a, b] = attendanceOf(d, d.session, day);
          await mark(port, d.session, a!, "present");
          await mark(port, d.session, b!, "late");
          d = await loadLive(port, session["id"]);
          let here = attendanceOf(d, d.session, day);
          expect(here.filter((h) => h.mark !== "none").map((h) => h.mark).sort()).toEqual(["late", "present"]);
          await mark(port, d.session, here.find((h) => h.mark === "late")!, "present");
          here = attendanceOf(await loadLive(port, session["id"]), d.session, day);
          expect(here.filter((h) => h.mark === "present").length).toBe(2);
          const quiz = d.assignments.find((x) => x["title"] === "Unit 4 check")!;
          await openQuizNow(port, quiz, now);
          expect(new Date(String((await port.rows("assignments")).find((x) => x["id"] === quiz["id"])!["opened_live_at"])).toISOString()).toBe(now);
          const lesson = d.lessons.find((l) => l["title"] === "Lesson 14")!;
          await shareNow(port, d, lesson, now);
          expect(new Date(String((await port.rows("class_releases")).find((r) => r["lesson_id"] === lesson["id"] && r["class_id"] === d.session["class_id"])!["opens_at"])).toISOString()).toBe(now);
        });
        it("the assistant marks; the code, a quiz and a release are refused", async () => {
          const { port, session } = await sessionOf("assistant", 11);
          const d = await loadLive(port, session["id"]);
          const day = String(d.session["starts_at"]).slice(0, 10);
          await mark(port, d.session, attendanceOf(d, d.session, day)[0]!, "absent");
          expect(attendanceOf(await loadLive(port, session["id"]), d.session, day)[0]!.mark).toBe("absent");
          const now = new Date().toISOString();
          await expect(newCode(port, d.session, now)).rejects.toThrow();
          await expect(openQuizNow(port, d.assignments[0]!, now)).rejects.toThrow();
          await expect(shareNow(port, d, d.lessons[0]!, now)).rejects.toThrow();
        });
      });

      describe("E2 courses", () => {
        it("the head makes a draft, gives it ways in (a price in parts, a collection, 30 days), copies it, publishes it", async () => {
          const head = await at.port("head");
          const made = await newCourse(head, `Advanced Email Writing ${engine}`, "recorded");
          expect(made).toMatchObject({ state: "draft", owner: "school" });
          let d = await loadCourses(head);
          const course = d.courses.find((c) => c["id"] === made["id"])!;
          const work = d.plans.find((p) => p["name"] === "Work collection")!;
          await saveWays(head, d, course, { ...waysFormOf(course, null, d.planCourses), price: "90", parts: true, plans: [String(work["id"])], refund: "d30", credit: true }, t);
          d = await loadCourses(head);
          expect(d.offers!.find((o) => o["course_id"] === made["id"])).toMatchObject({ price: 90, parts: 3, part_price: 30, refund_rule: "d30", state: "draft" });
          expect(d.planCourses.filter((p) => p["course_id"] === made["id"]).map((p) => String(p["plan_id"]))).toEqual([String(work["id"])]);
          expect(d.courses.find((c) => c["id"] === made["id"])).toMatchObject({ credit_able: true });
          await saveWays(head, d, d.courses.find((c) => c["id"] === made["id"])!, { ...waysFormOf(d.courses.find((c) => c["id"] === made["id"])!, d.offers!.find((o) => o["course_id"] === made["id"])!, d.planCourses), plans: [] }, t);
          expect((await head.rows("plan_courses")).some((p) => p["course_id"] === made["id"])).toBe(false);
          const emails = d.courses.find((c) => c["title"] === "Business English Emails")!;
          const copy = await copyCourse(head, emails["id"], new Date().toISOString(), t);
          expect(copy).toMatchObject({ title: "Business English Emails (copy)", state: "draft" });
          const lessons = await head.rows("lessons");
          expect(lessons.filter((l) => l["course_id"] === copy["id"]).length).toBe(lessons.filter((l) => l["course_id"] === emails["id"]).length);
          await moveCourse(head, made, "published");
          expect((await head.rows("courses")).find((c) => c["id"] === made["id"])).toMatchObject({ state: "published" });
        });
        it("the teacher writes their course's own columns, sends a draft for review, and is refused the rest", async () => {
          const owner = await at.port("owner");
          const teacher = await at.port("teacher");
          const draft = await owner.create("courses", { title: `Daniel's draft ${engine}`, kind: "recorded", state: "draft", owner: "school" });
          const daniel = (await owner.rows("staff")).find((s) => s["name"] === "Daniel Okafor")!;
          await owner.create("course_staff", { course_id: draft["id"], staff_id: daniel["id"], role: "teacher", grades: true });
          const d = await loadCourses(teacher);
          expect(coursesFor(d, teacher.me()).map((c) => c["title"])).toContain(`Daniel's draft ${engine}`);
          const mine = d.courses.find((c) => c["id"] === draft["id"])!;
          expect(await saveDetails(teacher, mine, { subtitle: "Write it once", title: "Not mine to rename" })).toMatchObject({ subtitle: "Write it once", title: `Daniel's draft ${engine}` });
          await expect(teacher.update("courses", draft["id"], { title: "Renamed" })).rejects.toThrow();
          await expect(moveCourse(teacher, mine, "published")).rejects.toThrow();
          await moveCourse(teacher, mine, "review");
          expect((await owner.rows("courses")).find((c) => c["id"] === draft["id"])).toMatchObject({ state: "review" });
          await expect(newCourse(teacher, "Mine", "recorded")).rejects.toThrow();
          const emails = d.courses.find((c) => c["title"] === "Business English Emails")!;
          await expect(saveWays(teacher, d, emails, { ...waysFormOf(emails, d.offers!.find((o) => o["course_id"] === emails["id"]) ?? null, d.planCourses), price: "1" }, t)).rejects.toThrow();
          await expect(teacher.update("courses", emails["id"], { self_study: true })).rejects.toThrow();
        });
        it("an approved course is the school's: the head reopens it, the instructor edits it in review; the head's FernUSG switch", async () => {
          const owner = await at.port("owner");
          const instructor = await at.port("instructor");
          const kofi = (await owner.rows("staff")).find((s) => s["name"] === "Kofi Mensah")!;
          await owner.update("staff", kofi["id"], { user_id: instructor.me().id });
          const lab = (await loadCourses(await at.port("instructor"))).courses.find((c) => c["title"] === "Pronunciation Lab: English sounds")!;
          expect(lab["state"]).toBe("published");
          const port = await at.port("instructor");
          // Published: the instructor's edit is refused, by the screen and by Adminium (D50, T19b A6).
          expect(await saveDetails(port, lab, { subtitle: `Sounds ${engine}` })).toBeNull();
          await expect(port.update("courses", lab["id"], { subtitle: `Sounds ${engine}`, state: "review" })).rejects.toThrow();
          const head = await at.port("head");
          await moveCourse(head, lab, "review");
          const reopened = (await port.rows("courses")).find((c) => c["id"] === lab["id"])!;
          expect(await saveDetails(port, reopened, { subtitle: `Sounds ${engine}` })).toMatchObject({ state: "review", subtitle: `Sounds ${engine}` });
          await expect(port.update("courses", lab["id"], { state: "published" })).rejects.toThrow();
          await expect(port.update("courses", lab["id"], { places: 9 })).rejects.toThrow();
          await moveCourse(head, lab, "published");
          await head.update("courses", lab["id"], { self_study: true });
          expect((await head.rows("courses")).find((c) => c["id"] === lab["id"])).toMatchObject({ state: "published", self_study: true });
        });
      });
    });
  });
});
