/**
 * T15b'S SCREENS' WRITES ON A BUILT ADMINIUM, ON EVERY ENGINE: E6 Classes, E8 Grading, E9 Discussion, E10
 * Announcements, E13 Attendance, E16 Messages, and E11/E12's reads.
 *
 * Tessera installed with its sample (`testing/staffInstall.ts`): the teacher signed in as Daniel Okafor (B1 Evenings,
 * also listed on Teen B1), the assistant as Leonor Dias, the instructor as Kofi Mensah, and the office, finance and the
 * head. Each write goes through the same staff port and the same exported function the screen uses, as the role that
 * makes it; each refusal is the server's, as the role that may not. Row limits are Adminium's (`belongs.ts`).
 *
 * Runs where `contract.test.ts` runs; four ports from `TEACHING_PORT_BASE` (5091).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { loadAttendance, markAttendance, markOf, seeNote, heldSessions } from "../screens/staff/Attendance.tsx";
import { decideExtension, extensionsOf, factsOf, loadClasses, moveStudent, offerPlace, setExtraTime, waitingOf } from "../screens/staff/Classes.tsx";
import { answer, decide, loadDiscussion, reportsOf, unanswered } from "../screens/staff/Discussion.tsx";
import { loadGrading, queueOf, saveGrade, totalOf } from "../screens/staff/Grading.tsx";
import { announce, audiencesFor, inboxOf, loadTalk, reply, startConversation } from "../screens/staff/Messages.tsx";
import { loadPeople, studentLines } from "../screens/staff/People.tsx";
import { myClasses } from "../screens/staff/teach.ts";
import { ENGINES, missing, serverVersion } from "../testing/contract-harness.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["TEACHING_PORT_BASE"] ?? 5091);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");
const now = () => new Date().toISOString();

describe.skipIf(why !== null)(`T15b's teaching screens on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let today: string;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_teach_${engine}${SUFFIX}`);
        // Kofi's staff row signs in as the instructor (his own course: Pronunciation Lab).
        const owner = await at.port("owner");
        const kofi = (await owner.rows("staff")).find((s) => s["name"] === "Kofi Mensah")!;
        await owner.update("staff", kofi["id"], { user_id: (await at.port("instructor")).me().id });
        today = owner.today();
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      describe("E6 Classes", () => {
        it("the teacher reaches his own classes; grants Chiara's extension; sets extra time and nothing else of a place", async () => {
          const teacher = await at.port("teacher");
          const d = await loadClasses(teacher);
          expect(myClasses(d, teacher.me()).map((c) => c["name"]).sort()).toEqual(["B1 Evenings", "Teen B1"]);
          // Adminium limits his rows: German A2 Intensive (Tomás's) and its waiting list are not there.
          expect(d.classes.map((c) => c["name"])).not.toContain("German A2 Intensive");
          expect(d.waiting).toEqual([]);
          const b1 = d.classes.find((c) => c["name"] === "B1 Evenings")!;
          const f = factsOf(d, b1["id"], today)!;
          expect(f.students).toHaveLength(14);
          const asked = extensionsOf(d, f).asked[0]!;
          expect(await decideExtension(teacher, asked, true, t)).toMatchObject({ state: "granted", decided_by: teacher.me().id });
          const mei = f.students.find((p) => p["name"] === "Mei Lin")!;
          expect(await setExtraTime(teacher, d, b1["id"], mei["id"], "50", t)).toMatchObject({ extra_time: 50 });
          const place = d.members.find((m) => m["class_id"] === b1["id"] && m["person_id"] === mei["id"])!;
          // The place itself is the office's (D43): the teacher may not end it.
          await expect(teacher.update("class_members", place["id"], { left_on: today })).rejects.toThrow();
        });
        it("the office offers German A2's first place and moves Lucas to a Saturday group; the teacher may not offer", async () => {
          const office = await at.port("office");
          const b1 = (await loadClasses(office)).classes.find((c) => c["name"] === "B1 Evenings")!;
          const saturday = await office.create("classes", { name: `B1 Evenings — Saturday ${engine}`, course_id: b1["course_id"], term_id: b1["term_id"], state: "planned" });
          const d = await loadClasses(office);
          const german = factsOf(d, d.classes.find((c) => c["name"] === "German A2 Intensive")!["id"], today)!;
          const first = waitingOf(d, german)[0]!;
          expect(await offerPlace(office, first, now(), t)).toMatchObject({ state: "offered" });
          const lucas = d.people.find((p) => p["name"] === "Lucas Ferreira")!;
          await moveStudent(office, d, lucas["id"], b1["id"], saturday["id"], today, t);
          const after = await loadClasses(office);
          expect(factsOf(after, saturday["id"], today)!.students.map((p) => p["name"])).toEqual(["Lucas Ferreira"]);
          expect(factsOf(after, b1["id"], today)!.students.map((p) => p["name"])).not.toContain("Lucas Ferreira");
          const teacher = await at.port("teacher");
          await expect(teacher.update("waiting_list", waitingOf(after, german)[1]!["id"], { state: "offered" })).rejects.toThrow();
        });
      });

      describe("E11 and E12", () => {
        it("the teacher reads B1's students with progress; no purchases; the office's guardians and moves read", async () => {
          const teacher = await at.port("teacher");
          const d = await loadPeople(teacher);
          const b1 = d.classes.find((c) => c["name"] === "B1 Evenings")!;
          expect(studentLines(d, b1["id"], today, now()).length).toBeGreaterThanOrEqual(13);
          expect(d.purchases).toEqual([]);
          expect(d.links.length).toBeGreaterThan(0);
          await expect(teacher.rows("purchases")).rejects.toThrow();
          expect((await loadPeople(await at.port("finance"))).purchases.length).toBeGreaterThan(0);
        });
      });

      describe("E13 Attendance", () => {
        it("the teacher and the assistant mark B1's sessions; the office may not; a note is seen by the teacher, who writes nothing else of it", async () => {
          const teacher = await at.port("teacher");
          let d = await loadAttendance(teacher);
          const b1 = d.classes.find((c) => c["name"] === "B1 Evenings")!;
          const held = heldSessions(d, b1["id"], now());
          const s1 = held[0]!;
          const aylin = d.people.find((p) => p["name"] === "Aylin Demir")!;
          await markAttendance(teacher, d, s1["id"], aylin["id"], "late");
          d = await loadAttendance(teacher);
          expect(markOf(d, s1["id"], aylin["id"])).toBe("late");
          const assistant = await at.port("assistant");
          const ad = await loadAttendance(assistant);
          // B1 Evenings and the office's new Saturday group (the same course); no other teacher's class.
          const hers = myClasses(ad, assistant.me()).map((c) => String(c["name"]));
          expect(hers).toContain("B1 Evenings");
          expect(hers.every((n) => n.startsWith("B1 Evenings"))).toBe(true);
          await markAttendance(assistant, ad, s1["id"], aylin["id"], "present");
          expect(markOf(await loadAttendance(teacher), s1["id"], aylin["id"])).toBe("present");
          const office = await at.port("office");
          await expect(markAttendance(office, await loadAttendance(office), s1["id"], aylin["id"], "absent")).rejects.toThrow();
          const note = await office.create("absence_notes", { person_id: aylin["id"], from_on: today, to_on: today, reason: "other" });
          const seen = await seeNote(teacher, note, now(), t);
          expect(seen).toMatchObject({ seen_by: teacher.me().id });
          await expect(teacher.update("absence_notes", note["id"], { reason: "family" })).rejects.toThrow();
        });
      });

      describe("E8 Grading", () => {
        it("the teacher saves an essay (the column made) and a paragraph (graded); the assistant marks on the column; finance may not", async () => {
          const teacher = await at.port("teacher");
          let d = await loadGrading(teacher);
          const q = queueOf(d, teacher.me());
          expect(q.length).toBe(5);
          const essay = q.find((p) => p.kind === "essay")!;
          const grade = await saveGrade(teacher, d, essay, totalOf(essay, [], ["8"], t), "Say by when.", now(), t);
          expect(grade).toMatchObject({ graded_by: teacher.me().id, released: true });
          expect(Number(grade["mark"])).toBe(22);
          d = await loadGrading(teacher);
          const work = queueOf(d, teacher.me()).find((p) => p.kind === "work")!;
          await saveGrade(teacher, d, work, totalOf(work, [], ["70"], t), "", now(), t);
          d = await loadGrading(teacher);
          expect(d.submissions.find((s) => s["id"] === work.row["id"])!["state"]).toBe("graded");
          const assistant = await at.port("assistant");
          const ad = await loadGrading(assistant);
          const next = queueOf(ad, assistant.me()).find((p) => p.kind === "essay")!;
          expect(await saveGrade(assistant, ad, next, totalOf(next, [], ["5"], t), "", now(), t)).toMatchObject({ graded_by: assistant.me().id });
          await expect((await at.port("finance")).create("grades", { grade_item_id: grade["grade_item_id"], course_id: essay.assignment["course_id"], person_id: essay.personId, mark: 1 })).rejects.toThrow();
        });
        it("the instructor reads only Pronunciation Lab's work, and no people", async () => {
          const instructor = await at.port("instructor");
          const d = await loadGrading(instructor);
          expect(d.people).toEqual([]);
          expect(d.courses.map((c) => c["title"])).toEqual(["Pronunciation Lab: English sounds"]);
          expect(queueOf(d, instructor.me())).toEqual([]);
        });
      });

      describe("E9 Discussion", () => {
        it("the teacher answers Mei Lin and decides a report about Kenji's question; the reporter is the head's to know; the assistant may not decide", async () => {
          const teacher = await at.port("teacher");
          let d = await loadDiscussion(teacher);
          const qs = unanswered(d, teacher.me());
          expect(qs.length).toBe(3);
          expect(await answer(teacher, qs[0]!, `After "mind", use -ing (${engine}).`, now(), t)).toMatchObject({ parent_id: qs[0]!["id"], staff_author: teacher.me().id });
          const head = await at.port("head");
          await head.create("reports", { post_id: qs[1]!["id"], reason: "off_topic", state: "open" });
          d = await loadDiscussion(teacher);
          const open = reportsOf(d, teacher.me()).open;
          expect(open).toHaveLength(1);
          await expect(decide(await at.port("assistant"), await loadDiscussion(await at.port("assistant")), open[0]!, "hidden", "Off-topic", t)).rejects.toThrow();
          expect(await decide(teacher, d, open[0]!, "hidden", "Off-topic", t)).toMatchObject({ decision: "hidden", decided_by: teacher.me().id });
          d = await loadDiscussion(teacher);
          expect(d.posts.find((p) => p["id"] === qs[1]!["id"])!["hidden"]).toBe(true);
          expect(reportsOf(d, teacher.me()).open).toEqual([]);
        });
      });

      describe("E16 Messages and E10 Announcements", () => {
        it("the teacher sees his courses' threads, replies, writes to Aylin; Leo's thread copies Carla", async () => {
          const teacher = await at.port("teacher");
          let d = await loadTalk(teacher);
          // The invoice thread (no course) is the office's: Adminium doesn't give it to a teacher.
          expect(inboxOf(d, teacher.me()).map((c) => c["subject"])).toEqual(["Room 4 on Wednesday"]);
          const leo = inboxOf(d, teacher.me())[0]!;
          expect(leo["copies_guardian"]).toBe(true);
          expect(await reply(teacher, leo, `See you there (${engine}).`, t)).toMatchObject({ from: "staff", staff_author: teacher.me().id });
          const aylin = d.people.find((p) => p["name"] === "Aylin Demir")!;
          const b1 = d.courses.find((c) => c["title"] === "B1 Evenings — Term 1")!;
          const c = await startConversation(teacher, d, aylin["id"], b1["id"], "Your Unit 4 essay", "Well done.", t);
          expect(c).toMatchObject({ copies_guardian: false });
          d = await loadTalk(teacher);
          expect(inboxOf(d, teacher.me()).map((x) => x["subject"])).toContain("Your Unit 4 essay");
          // A conversation on a course he doesn't teach is refused him.
          const a1 = (await (await at.port("owner")).rows("courses")).find((x) => x["title"] === "Portuguese for Newcomers (A1)")!;
          await expect(teacher.create("conversations", { person_id: aylin["id"], course_id: a1["id"], subject: "Not mine", copies_guardian: false })).rejects.toThrow();
        });
        it("the teacher announces to B1 Evenings; not to another teacher's class; the head to everyone", async () => {
          const teacher = await at.port("teacher");
          const d = await loadTalk(teacher);
          const b1 = audiencesFor(d, teacher.me(), t).find((a) => a.label === "B1 Evenings — Term 1")!;
          expect(await announce(teacher, d, b1.key, `Thursday we meet online (${engine}).`, now(), t)).toMatchObject({ audience: "class", sent_by: teacher.me().id });
          const owner = await at.port("owner");
          const german = (await owner.rows("classes")).find((c) => c["name"] === "German A2 Intensive")!;
          await expect(teacher.create("announcements", { audience: "class", class_id: german["id"], course_id: german["course_id"], title: "Not mine", body: "x", sent_at: now(), sent_by: teacher.me().id })).rejects.toThrow();
          const head = await at.port("head");
          expect(await announce(head, await loadTalk(head), "everyone", `The school is closed on Friday (${engine}).`, now(), t)).toMatchObject({ audience: "everyone" });
        });
      });
    });
  });
});
