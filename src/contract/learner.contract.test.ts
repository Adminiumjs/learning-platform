/**
 * THE SCHOOL'S OWN PAGES ON A BUILT ADMINIUM 0.4.0-rc.17, ON EVERY ENGINE (plan 92 app-engine).
 *
 * Tessera installed with all three parts and its sample (`testing/staffInstall.ts`), the public side switched on, and
 * learners, a guardian and a company's buyer signed in by the link Adminium e-mails them (`testing/learners.ts`), each
 * through the learner's port the pages use (`publicSource`). Every promise of plan 92 §12 the engine now keeps is
 * proved here as the role that makes each write, and every refusal as the role that may not:
 *
 *   D43  the install refuses a public entry that writes a gate's source; a learner opens what a way in gives, and a
 *        credit only while the person's OWN membership is current (M9);
 *   D45  a guardian link reaches the student only with both proofs; an invited link reaches nothing; the office
 *        cannot activate one without them;
 *   D46  completion is the server's stamp from the time watched; a certificate is made once when an enrolment
 *        completes (LA32);
 *   D52  a guardian's session reads the student's tabs and never a lesson;
 *   and the doors LA6 (seats), LA7 (calendar), LA13 (keep me signed in), LA20 (session code), LA22 (recordings' class),
 *   LA24 (outline), LA25 (my data), LA3 + LA33 (a recording uploaded from E7 and played by its class only).
 *
 * Runs where `contract.test.ts` runs; four ports from `LEARNER_PORT_BASE` (5021).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DoorError, refFor } from "../data/doors.ts";
import { afterSignIn } from "../screens/customer/signInFlow.ts";
import { enrol, loadAdmissions } from "../screens/staff/Admissions.tsx";
import { addVideoLink, loadLesson } from "../screens/staff/LessonEditor.tsx";
import { loadRecordings, uploadRecording } from "../screens/staff/Recordings.tsx";
import { translator } from "../i18n/index.tsx";
import { ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { firstUnopenedGoes } from "../testing/emptySchool.ts";
import { openSchool, reachable, signIn, type Learner, type School } from "../testing/learners.ts";
import { payOnDemo } from "../testing/pay.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";
import { NotInTestMode } from "../data/port.ts";
import type { Row } from "../staff/port.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["LEARNER_PORT_BASE"] ?? 5021);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
/** The status a refused promise answered with (the client's error or a raw door's). */
const refusal = async (p: Promise<unknown>): Promise<number | string> =>
  p.then(
    () => "allowed",
    (e: unknown) => (e as { status?: number }).status ?? (e as Error).message,
  );

describe.skipIf(why !== null)(`the school's pages on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let school: School;
      let courses: Row[];
      let lessons: Row[];
      const course = (title: string) => courses.find((c) => c["title"] === title)!;
      const lessonsOf = (title: string) => lessons.filter((l) => str(l["course_id"]) === str(course(title)["id"]));
      const people: Record<string, Learner> = {};
      const as = async (name: string, options: { remember?: boolean } = {}): Promise<Learner> => (people[name] ??= await signIn(at, school, await reachable(at, name), options));

      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_learner_${engine}${SUFFIX}`);
        school = await openSchool(at);
        const owner = await at.port("owner");
        courses = await owner.rows("courses");
        lessons = await owner.rows("lessons");
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      describe("D43: a gate's sources", () => {
        it("the install refuses a public entry that writes a gate's source column (LA1's install check)", async () => {
          const { appBundle } = await import("../testing/contract-harness.ts");
          const forged = appBundle({
            version: "0.2.9",
            edit: (m) => {
              (m["publicAccess"] as unknown[]).push({ table: "enrolments", methods: ["POST"], select: ["id"], writable: ["course_id", "state"], claimedBy: { table: "people", column: "person_id" }, level: "verified" });
            },
          });
          const reply = await at.owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(forged.integrity)}`, forged.buffer);
          if (reply.status < 400) {
            const plan = await at.owner.post<{ plan: { installable: boolean } }>("/api/v1/apps/plan", { key: forged.key, version: forged.version, connectionId: at.connectionId });
            expect(plan.status !== 200 || plan.body.plan.installable === false).toBe(true);
            expect(JSON.stringify(plan.body)).toContain('"enrolments.state" is read by the holds of publicAccess');
          } else {
            expect(reply.status).toBe(422);
            expect(JSON.stringify(reply.body)).toContain('\\"enrolments.state\\" is read by the holds of publicAccess');
          }
        }, 120_000);

        it("a learner reads the lessons of a course they hold, and none of one they don't", async () => {
          const aylin = await as("Aylin Demir");
          const held = new Set((await aylin.client.list<Row>("lessons", { limit: 200 })).data.map((l) => str(l["course_id"])));
          // Paid once (c1), free (c6), and B1 Evenings through her class's releases (c7).
          for (const title of ["Portuguese for Newcomers (A1)", "Spanish Starter", "B1 Evenings — Term 1"]) expect(held.has(str(course(title)["id"])), title).toBe(true);
          expect(held.has(str(course("Meetings in English")["id"]))).toBe(false);
          // Her credit (c2) is spent on the sample's membership, a test one (LA28): it opens nothing for her session, and
          // the enrolment the credit left opens nothing either (T19a F8), so the membership decides alone.
          expect(held.has(str(course("Business English Emails")["id"])), "Business English Emails").toBe(false);
          const foreign = lessonsOf("Meetings in English")[0]!;
          expect(await refusal(aylin.port.lesson(str(foreign["id"])))).toBe(404);
        }, 180_000);

        it("a credit opens nothing on another person's membership, a lapsed one, or a test one outside a rehearsal (LA1, M9)", async () => {
          const owner = await at.port("owner");
          const members = await owner.rows("memberships");
          const people = await owner.rows("people");
          const personOf = (name: string) => people.find((p) => p["name"] === name)!["id"];
          const memberOf = (name: string) => members.find((m) => str(m["person_id"]) === str(personOf(name)))!;
          const meetings = course("Meetings in English")["id"];
          // Priyanka spends a credit of Aylin's membership (a forged unlock: staff wrote it): it opens nothing.
          await owner.create("course_unlocks", { person_id: personOf("Priyanka Rao"), course_id: meetings, membership_id: memberOf("Aylin Demir")["id"], period: "2026-10" });
          const priyanka = await as("Priyanka Rao");
          // A person who holds nothing at all is refused the list (403), not shown an empty one: both open nothing.
          const held = async (who: Learner): Promise<Row[]> =>
            who.client.list<Row>("lessons", { limit: 200 }).then(
              (r) => r.data,
              (e: { status?: number }) => {
                if (e.status === 403) return [];
                throw e;
              },
            );
          const reads = async (who: Learner) => (await held(who)).some((l) => str(l["course_id"]) === str(meetings));
          expect(await reads(priyanka)).toBe(false);
          // Her own Library membership is the sample's, so a test membership (LA28): a credit of one counts only in a
          // staff rehearsal, never for a learner's session. (A live one's credit opening its course is the engine's
          // own proof, holds-courses.test.ts: this install has no payment service to take one.)
          await owner.create("course_unlocks", { person_id: personOf("Priyanka Rao"), course_id: meetings, membership_id: memberOf("Priyanka Rao")["id"], period: "2026-11" });
          expect(await reads(priyanka)).toBe(false);
          // Tom's own membership lapsed: an unlock of it, not recalled, opens nothing (D35).
          await owner.create("course_unlocks", { person_id: personOf("Tom Becker"), course_id: course("Portuguese for Newcomers (A1)")["id"], membership_id: memberOf("Tom Becker")["id"], period: "2026-11" });
          const tom = await as("Tom Becker");
          expect((await held(tom)).some((l) => str(l["course_id"]) === str(course("Portuguese for Newcomers (A1)")["id"]))).toBe(false);
        }, 240_000);

        it("an enrolment is written only by a role with the source door: finance is refused, the office enrols (LA1 SP1)", async () => {
          const finance = await at.port("finance");
          const office = await at.port("office");
          const people = await office.rows("people");
          const tom = people.find((p) => p["name"] === "Tom Becker")!;
          const values = { person_id: tom["id"], course_id: course("Café Portuguese")["id"], way: "office", starts_at: new Date().toISOString(), state: "active" };
          await expect(finance.create("enrolments", values)).rejects.toThrow();
          const made = await office.create("enrolments", values);
          expect(made["written_by"]).toBe("staff");
        }, 120_000);
      });

      describe("D46: a lesson's progress, and completion", () => {
        it("a learner keeps their place and tick on a lesson they hold; the time is the server's measure, completion its stamp (LA48)", async () => {
          const aylin = await as("Aylin Demir");
          const mine = async () => (await aylin.client.list<Row>("progress", { limit: 200 })).data.find((p) => str(p["lesson_id"]) === str(lesson["id"]))!;
          const started = new Set((await aylin.client.list<Row>("progress", { limit: 200 })).data.map((p) => str(p["lesson_id"])));
          const lesson = lessonsOf("Spanish Starter").find((l) => (Number(l["minutes"]) || 0) > 0 && l["opens_at"] == null && !started.has(str(l["id"])))!;
          // A film, as long as the school says: it is finished by watching it.
          const school = await at.port("owner");
          await addVideoLink(school, await loadLesson(school, lesson["id"]), "https://youtu.be/dQw4w9WgXcQ", translator("en-US"));
          await school.update("lessons", lesson["id"], { minutes: lesson["minutes"] });
          const opened = Date.now();
          await aylin.port.savePosition(str(lesson["id"]), 30);
          const first = await mine();
          // The lesson's course is copied in by Adminium; she named the lesson only. A new row's time starts at nought.
          expect(str(first["course_id"])).toBe(str(lesson["course_id"]));
          expect(Number(first["seconds"])).toBe(0);
          let view = await aylin.port.lesson(str(lesson["id"]));
          expect([view.position, view.done]).toEqual([30, false]);
          // "I watched all of it", a moment later: the server counts no more than the time that passed (T19b A7).
          await aylin.port.savePosition(str(lesson["id"]), Number(lesson["minutes"]) * 60);
          const row = await mine();
          expect(Number(row["seconds"])).toBeLessThanOrEqual(Math.ceil((Date.now() - opened) / 1000) + 1);
          expect(row["completed_at"]).toBeNull();
          expect((await aylin.port.lesson(str(lesson["id"]))).done).toBe(false);
          // Time the school counts (here the office's own write) reaches the lesson's share: completion is the server's stamp.
          await (await at.port("owner")).update("progress", row["id"], { seconds: Number(lesson["minutes"]) * 60 });
          expect((await mine())["completed_at"]).not.toBeNull();
          view = await aylin.port.lesson(str(lesson["id"]));
          expect(view.done).toBe(true);
          // A held row cannot be moved to another lesson (`holds.changes`), nor made on a lesson she doesn't hold.
          expect(await refusal(aylin.client.update("progress", str(row["id"]), { lesson_id: lessonsOf("Spanish Starter")[1]!["id"] }))).toBe(400);
          expect(await refusal(aylin.client.create("progress", { lesson_id: lessonsOf("Meetings in English")[0]!["id"], seconds: 5 }))).not.toBe("allowed");
        }, 180_000);

        it("nobody of the sample waits for their account, also who made it alone", async () => {
          const grace = (await (await at.port("owner")).rows("people")).find((p) => p["name"] === "Grace Kim")!;
          expect(grace).toMatchObject({ came_by: "self", waiting_since: null });
          expect(await firstUnopenedGoes(at.owner)).toBeNull();
        }, 60_000);

        it("her notes on the lesson: added, edited, taken back", async () => {
          const aylin = await as("Aylin Demir");
          const lesson = str(lessonsOf("Spanish Starter")[0]!["id"]);
          await aylin.port.addNote(lesson, 12, "hola");
          const [note] = await aylin.port.notes(lesson);
          await aylin.port.editNote(note!.id, "hola!");
          expect((await aylin.port.notes(lesson)).map((n) => n.body)).toEqual(["hola!"]);
          await aylin.port.deleteNote(note!.id);
          expect(await aylin.port.notes(lesson)).toEqual([]);
        }, 120_000);

        it("an enrolment counts its finished lessons (LA38, LA49); a certificate is made once when it completes (LA32)", async () => {
          const owner = await at.port("owner");
          const spanish = course("Spanish Starter");
          const people = await owner.rows("people");
          const aylinId = people.find((p) => p["name"] === "Aylin Demir")!["id"];
          const enrolment = (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === str(aylinId) && str(e["course_id"]) === str(spanish["id"]))!;
          const mine = async () => (await owner.rows("progress")).filter((p) => str(p["person_id"]) === str(aylinId) && str(p["course_id"]) === str(spanish["id"]));
          // Every lesson of the course she hasn't finished yet, ticked: each row is linked to the enrolment by Adminium.
          const aylin = await as("Aylin Demir");
          for (const lesson of lessonsOf("Spanish Starter")) {
            const row = (await mine()).find((p) => str(p["lesson_id"]) === str(lesson["id"]));
            if (str(row?.["completed_at"]) === "") await aylin.port.markDone(str(lesson["id"]), true);
          }
          expect((await mine()).every((p) => str(p["enrolment_id"]) === str(enrolment["id"]))).toBe(true);
          const now = async () => (await owner.rows("enrolments")).find((e) => e["id"] === enrolment["id"])!;
          expect(Number((await now())["lessons_done"])).toBe(lessonsOf("Spanish Starter").length);
          expect([Number((await now())["complete"]), str((await now())["completed_at"]) !== ""], "complete, completed").toEqual([1, true]);
          const made = await until(async () => {
            const found = (await owner.rows("certificates")).filter((c) => str(c["enrolment_id"]) === str(enrolment["id"]));
            return found.length > 0 ? found : undefined;
          }, "the certificate", 60_000, 1_000);
          expect(made).toHaveLength(1);
          expect(made[0]).toMatchObject({ title: "Spanish Starter", person_id: aylinId });
          expect(str(made[0]!["code"])).toMatch(/^CRT-[A-Z0-9]{10}$/);
          expect(str((await now())["completed_at"])).not.toBe("");
          // Nobody writes the count: what a staff write says of it is not kept.
          await owner.update("enrolments", enrolment["id"], { lessons_done: 0 }).catch(() => undefined);
          expect(Number((await now())["lessons_done"])).toBe(lessonsOf("Spanish Starter").length);
          // One lesson's tick taken back, then given again: the count follows, and completing again makes none.
          const first = (await mine()).find((p) => str(p["marked_done_at"]) !== "")!;
          await aylin.port.markDone(str(first["lesson_id"]), false);
          expect(Number((await now())["lessons_done"])).toBe(lessonsOf("Spanish Starter").length - 1);
          await aylin.port.markDone(str(first["lesson_id"]), true);
          await new Promise((r) => setTimeout(r, 3_000));
          expect((await owner.rows("certificates")).filter((c) => str(c["enrolment_id"]) === str(enrolment["id"]))).toHaveLength(1);
        }, 240_000);
      });

      describe("the catalogue and the week (LA24, LA7, LA20)", () => {
        it("the certificate check shows the holder's initials, or their full name once they chose it (D53, LA52)", async () => {
          const owner = await at.port("owner");
          const aylinId = (await owner.rows("people")).find((p) => p["name"] === "Aylin Demir")!["id"];
          const cert = (await owner.rows("certificates")).find((c) => str(c["person_id"]) === str(aylinId) && str(c["code"]) !== "")!;
          const { createPublicClient } = await import("@adminiumjs/public-client");
          const { publicSource } = await import("../data/publicSource.ts");
          const visitor = publicSource(createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!);
          await owner.update("people", aylinId, { certificate_name: "initials" });
          expect(await visitor.checkCertificate(str(cert["code"]))).toMatchObject({ name: "A. D.", initials: true });
          const aylin = await as("Aylin Demir");
          await aylin.client.update("people#details", str(aylinId), { certificate_name: "full" });
          expect(await visitor.checkCertificate(str(cert["code"]))).toMatchObject({ name: "Aylin Demir", initials: false });
        }, 180_000);

        it("S2c: a visitor reads an open course's lessons with no sign-in, and never a lesson of a course that is not open", async () => {
          const { createPublicClient } = await import("@adminiumjs/public-client");
          const { publicSource } = await import("../data/publicSource.ts");
          const bare = createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!;
          const visitor = publicSource(bare);
          const open = course("Café Portuguese");
          expect(open["open"]).toBe(true);
          const first = lessonsOf("Café Portuguese").find((l) => l["opens_at"] == null || str(l["opens_at"]) <= new Date().toISOString())!;
          const read = await visitor.lesson(str(first["id"]));
          expect([read.title, read.courseId]).toEqual([str(first["title"]), str(open["id"])]);
          expect(read.body ?? "").toBe(str(first["body"]));
          // A closed course's lesson, by its own key, through the open entry: not there.
          const closed = lessonsOf("Portuguese for Newcomers (A1)").find((l) => l["preview"] !== true)!;
          expect(await refusal(visitor.lesson(str(closed["id"])))).not.toBe("allowed");
          const openRef = Object.entries((await bare.config()).refs).find(([, c]) => c.expose.includes("course_open") && c.expose.includes("body"))![0];
          const listed = (await bare.list<Row>(openRef, { limit: 200 })).data;
          expect(listed.length).toBeGreaterThan(0);
          expect(listed.every((l) => str(l["course_id"]) === str(open["id"]))).toBe(true);
          // The school closes the course: its lessons are no one's to read without a place.
          const owner = await at.port("owner");
          await owner.update("courses", open["id"], { open: false });
          expect((await bare.list<Row>(openRef, { limit: 200 })).data).toEqual([]);
          await owner.update("courses", open["id"], { open: true });
        }, 180_000);

        it("a visitor reads a published course's outline, never a lesson body but a preview's", async () => {
          const { createPublicClient } = await import("@adminiumjs/public-client");
          const { publicSource } = await import("../data/publicSource.ts");
          const visitor = publicSource(createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!);
          const outline = await visitor.outline(str(course("Portuguese for Newcomers (A1)")["id"]));
          expect(outline.length).toBeGreaterThan(1);
          expect(outline.flatMap((m) => m.lessons).length).toBe(lessonsOf("Portuguese for Newcomers (A1)").length);
          expect(await refusal(visitor.lesson(str(lessonsOf("Portuguese for Newcomers (A1)")[1]!["id"])))).not.toBe("allowed");
        }, 120_000);

        it("the week shows her class's sessions, and her private calendar link serves them", async () => {
          const aylin = await as("Aylin Demir");
          const week = await aylin.port.agenda("2000-01-01", "2100-01-01");
          expect(week.items.some((i) => i.kind === "session" && i.className === "B1 Evenings")).toBe(true);
          const link = await aylin.port.calendarFeed();
          const ics = await (await fetch(link.startsWith("http") ? link : `${at.server.base}${link}`)).text();
          expect(ics).toContain("BEGIN:VCALENDAR");
          expect(ics).toContain("B1 Evenings");
          const again = await aylin.port.resetCalendarFeed();
          expect(again).not.toBe(link);
          expect((await fetch(link.startsWith("http") ? link : `${at.server.base}${link}`)).status).not.toBe(200);
        }, 180_000);

        it("the code the teacher shows marks a class member present, with the recording notice (LA20, D19); a wrong code does not", async () => {
          // "Show the code" is the teacher's E-live (T15); here the owner moves the same column the action sets.
          const office = await at.port("owner");
          const evenings = (await office.rows("classes")).find((c) => c["name"] === "B1 Evenings")!;
          const session = (await office.rows("sessions")).filter((s) => str(s["class_id"]) === str(evenings["id"]) && s["state"] === "planned").sort((a, b) => str(a["starts_at"]).localeCompare(str(b["starts_at"])))[0]!;
          await office.update("sessions", session["id"], { code_opened_at: new Date().toISOString() });
          const code = str((await office.rows("sessions")).find((s) => s["id"] === session["id"])!["code"]);
          expect(code).toMatch(/^[A-Z0-9]{6}$/);
          const aylin = await as("Aylin Demir");
          expect(await aylin.port.sendSessionCode(str(session["id"]), code === "AAAAAA" ? "BBBBBB" : "AAAAAA")).toBe(false);
          expect(await aylin.port.sendSessionCode(str(session["id"]), code)).toBe(true);
          const aylinId = str((await office.rows("people")).find((p) => p["name"] === "Aylin Demir")!["id"]);
          const mark = (await office.rows("attendance")).find((a) => str(a["session_id"]) === str(session["id"]) && str(a["person_id"]) === aylinId)!;
          expect(mark).toMatchObject({ by: "code", mark: "present" });
          expect(str(mark["recorded_notice_at"])).not.toBe("");
          expect((await aylin.port.liveSession(str(session["id"]))).present).toBe(true);
          // Priyanka is in no evening class: the session is not hers to mark.
          const priyanka = await as("Priyanka Rao");
          expect(await refusal(priyanka.port.sendSessionCode(str(session["id"]), code))).not.toBe("allowed");
        }, 180_000);
      });

      describe("D45, D52: guardians (LA10)", () => {
        it("Carla follows Leo through a proved link and reads his tabs, never a lesson", async () => {
          const carla = await as("Carla Santos");
          const wards = await carla.port.wards();
          const leo = wards.find((w) => w.name === "Leo Santos")!;
          expect(leo).toBeDefined();
          const view = await carla.port.ward(leo.id);
          expect(view.student.name).toBe("Leo Santos");
          const lessonsRef = await carla.raw.ref("lessons", "read");
          expect(await refusal(carla.raw.send("GET", `/public/records/${lessonsRef}?limit=5`, undefined, { "x-adminium-public-for": leo.id }))).not.toBe("allowed");
          // A guardian writes an absence note for him, stamped as hers.
          await carla.port.sendAbsence(leo.id, "2030-01-07", "family", "");
          const office = await at.port("office");
          const note = (await office.rows("absence_notes")).find((n) => str(n["from_on"]).startsWith("2030-01-07"))!;
          expect(str(note["guardian_id"])).toBe(str((await office.rows("people")).find((p) => p["name"] === "Carla Santos")!["id"]));
        }, 180_000);

        it("an invited link (only the guardian's proof) reaches nothing of the student", async () => {
          const rita = await as("Rita Costa");
          expect(await rita.port.wards()).toEqual([]);
          const office = await at.port("office");
          const maya = (await office.rows("people")).find((p) => p["name"] === "Maya Costa")!;
          const gradesRef = await rita.raw.ref("grades", "read");
          const refused = await rita.raw.send("GET", `/public/records/${gradesRef}`, undefined, { "x-adminium-public-for": str(maya["id"]) }).then(
            () => null,
            (e: DoorError) => e.code,
          );
          expect(refused).toBe("PUBLIC_NOT_GUARDIAN");
        }, 180_000);

        it("the office cannot make a link active without both proofs (D45)", async () => {
          const office = await at.port("office");
          const people = await office.rows("people");
          const joana = people.find((p) => p["name"] === "Joana Pires")!;
          const invited = (await office.rows("guardian_links")).find((g) => str(g["student_id"]) === str(joana["id"]) && g["state"] === "invited")!;
          await expect(office.update("guardian_links", invited["id"], { state: "active" })).rejects.toThrow();
        }, 120_000);
      });

      describe("company seats (LA6)", () => {
        it("the buyer invites by address; the invited person takes the seat and holds the bundle's courses", async () => {
          const nuno = await as("Nuno Alves");
          const team = (await nuno.port.team())!;
          expect(team.seats).toBe(10);
          const office = await at.port("office");
          const email = `new.hire.${engine}@tessera-learners.dev`;
          await office.create("people", { name: `New Hire ${engine}`, email, state: "active", age_confirmed: true });
          await nuno.port.inviteSeat(email);
          const invite = (await nuno.port.team())!.invites.find((i) => i.email === email)!;
          expect(invite).toBeDefined();
          const hire = await signIn(at, school, email);
          const ref = await hire.raw.ref("seat_holders", "read");
          await hire.raw.send("POST", `/public/seats/${ref}/${invite.id}/take`, {});
          const held = new Set((await hire.client.list<Row>("lessons", { limit: 200 })).data.map((l) => str(l["course_id"])));
          expect(held.has(str(course("Business English Emails")["id"]))).toBe(true);
          expect(held.has(str(course("Meetings in English")["id"]))).toBe(true);
        }, 240_000);
      });

      describe("the account (LA13, LA25)", () => {
        it("kept signed in on this device: the device is listed, and the person's data downloads", async () => {
          const aylin = await signIn(at, school, await reachable(at, "Aylin Demir"), { remember: true });
          const devices = await aylin.port.devices();
          expect(devices.length).toBeGreaterThanOrEqual(1);
          expect(Date.parse(devices[0]!.keptUntil!)).toBeGreaterThan(Date.now());
          // Her own rows, as the zip Adminium hands out for an access request.
          const data = await aylin.port.myData();
          const bytes = new Uint8Array(await data.blob.arrayBuffer());
          expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]);
          expect(data.filename).toMatch(/\.zip$/);
        }, 180_000);
      });

      describe("somebody the office enrols signs in for the first time", () => {
        const NAMES = ["Nora Vance", "Emil Brandt"];
        let nora: Learner;
        let emil: Row;
        const rowOf = async (id: unknown) => (await (await at.port("owner")).rows("people")).find((p) => str(p["id"]) === str(id))!;

        beforeAll(async () => {
          // Enrolled as the office does it in Admissions: a new person, invited, who has said nothing about their age.
          const office = await at.port("office");
          const made: Row[] = [];
          for (const name of NAMES) {
            const data = await loadAdmissions(office);
            const cls = data.classes.find((c) => str(c["course_id"]) === str(course("B1 Evenings — Term 1")["id"]))!;
            made.push((await enrol(office, data, { personId: null, name, email: `${name.toLowerCase().replace(" ", ".")}@tessera-learners.dev`, classId: str(cls["id"]), paid: "none", amount: "" }, t)).person);
          }
          emil = made[1]!;
          nora = await signIn(at, school, str(made[0]!["email"]));
        }, 300_000);

        it("is asked their age once: the answer is kept, and the next sign-in goes straight on", async () => {
          const before = await nora.port.me();
          expect(before).toMatchObject({ name: "Nora Vance", ageConfirmed: false, minor: false });
          expect(afterSignIn(before)).toBe("age");
          await nora.port.confirmAge("adult");
          expect(afterSignIn(await nora.port.me())).toBe("done");
          expect(await rowOf(before!.id)).toMatchObject({ age_confirmed: true, minor: false });
          expect(afterSignIn(await (await signIn(at, school, nora.email)).port.me())).toBe("done");
        }, 240_000);

        it("saves their name and language on the account page", async () => {
          await nora.port.saveDetails(" Nora Vance-Lind ", "de-DE");
          expect(await nora.port.me()).toMatchObject({ name: "Nora Vance-Lind", language: "de-DE" });
          expect(await rowOf((await nora.port.me())!.id)).toMatchObject({ name: "Nora Vance-Lind", language: "de-DE" });
        }, 60_000);

        it("reaches no other person's record, and no other column of their own", async () => {
          const id = (await nora.port.me())!.id;
          const [mine, theirs] = [await rowOf(id), await rowOf(emil["id"])];
          expect((await nora.client.list<Row>("people", { limit: 50 })).data.map((p) => str(p["id"]))).toEqual([id]);
          for (const values of [{ name: "Not Emil" }, { name: "Not Emil", language: "de-DE" }]) expect(await refusal(nora.client.update("people#name", str(emil["id"]), values)), JSON.stringify(values)).toBe(404);
          for (const values of [{ age_confirmed: true }, { bill_city: "Porto" }]) expect(await refusal(nora.client.update("people#details", str(emil["id"]), values)), JSON.stringify(values)).toBe(404);
          for (const values of [{ minor: false }, { email: "else@tessera-learners.dev" }, { birth_date: "1990-01-01" }, { age_confirmed: false }, { state: "active" }, { name: "Nora" }]) expect(await refusal(nora.client.update("people#details", id, values)), JSON.stringify(values)).not.toBe("allowed");
          // No empty name, and no language the pages don't speak.
          for (const values of [{ name: "" }, { name: "  " }, { name: null }, { language: "de-DE" }, { name: "Nora", language: "tlh" }, { name: "Nora", language: "" }, { name: "Nora", minor: true }]) expect(await refusal(nora.client.update("people#name", id, values)), JSON.stringify(values)).not.toBe("allowed");
          expect([await rowOf(id), await rowOf(emil["id"])]).toEqual([mine, theirs]);
        }, 60_000);

        it("every write the school's pages make has an entry that allows it", async () => {
          const { refs } = await nora.client.config();
          const folder = fileURLToPath(new URL("../data/", import.meta.url));
          const code = readdirSync(folder).filter((f) => f.startsWith("public") && !f.includes(".test.")).map((f) => readFileSync(join(folder, f), "utf8")).join("\n");
          const writes = [
            ...[...code.matchAll(/client\.(create|update)(?:<\w+>)?\("([^"]+)"/g)].map((m) => [m[2]!, m[1]!] as const),
            ...[...code.matchAll(/\.ref\("([^"]+)", "(create|update)"\)/g)].map((m) => [m[1]!, m[2]!] as const),
          ];
          expect(writes.length).toBeGreaterThan(25);
          expect(writes.filter(([name, action]) => refFor(refs, name, action as "create" | "update") === null)).toEqual([]);
        }, 60_000);
      });

      describe("a class's recording (LA33 upload, LA3 playback)", () => {
        it("E7 uploads a recording file as the class's teacher; its class plays it by a signed link, nobody else", async () => {
          const office = await at.port("teacher");
          const d = await loadRecordings(office);
          const evenings = d.classes.find((c) => c["name"] === "B1 Evenings")!;
          const ended = d.sessions.filter((s) => str(s["class_id"]) === str(evenings["id"]) && s["recorded"] === true && str(s["ends_at"]) < new Date().toISOString() && !d.recordings.some((r) => str(r["session_id"]) === str(s["id"])))[0]!;
          // A tiny MP4: an `ftyp` box Adminium's sniffing reads as video.
          const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0, 0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31]);
          const row = await uploadRecording(office, d, ended["id"], new Blob([mp4], { type: "video/mp4" }), "session.mp4", new Date().toISOString(), t);
          expect(row["kind"]).toBe("file");
          const aylin = await as("Aylin Demir");
          const link = await aylin.client.mediaLink("recordings", str(row["id"]), "file");
          expect(link.kind).toBe("file");
          expect((await fetch(link.url!.startsWith("http") ? link.url! : `${at.server.base}${link.url!}`)).status).toBe(200);
          const priyanka = await as("Priyanka Rao");
          expect(await refusal(priyanka.client.mediaLink("recordings", str(row["id"]), "file"))).not.toBe("allowed");
        }, 180_000);

        it("recordings are a record class of no person, kept until their day (LA22)", async () => {
          const classes = JSON.stringify(ok(await at.owner.get<unknown>(`/api/v1/privacy/records/classes`)));
          expect(classes).toContain('"recordings"');
        }, 60_000);
      });

      describe("a course's own rows, held through the course (LA35, LA39)", () => {
        it("a holder reads the course's talk by short name and asks; someone who does not hold it reads and writes nothing there", async () => {
          const aylin = await as("Aylin Demir");
          const b1 = str(course("B1 Evenings — Term 1")["id"]);
          const asked = await aylin.port.posts(b1, "lesson");
          expect(asked.length).toBeGreaterThan(0);
          expect(asked.every((p) => !p.body.includes("@") && p.by !== "Mei-Lin Chen")).toBe(true);
          await aylin.port.ask(b1, null, `A question ${engine}`);
          expect((await aylin.port.posts(b1, "class")).some((p) => p.mine && p.body === `A question ${engine}`)).toBe(true);
          const other = asked.find((p) => !p.mine)!;
          await aylin.port.report(other.id, "rude", "");
          const priyanka = await as("Priyanka Rao");
          expect(await priyanka.port.posts(b1, "lesson").catch(() => [])).toEqual([]);
          expect(await refusal(priyanka.port.ask(b1, null, "Hi"))).not.toBe("allowed");
          expect(await refusal(priyanka.port.report(other.id, "rude", ""))).not.toBe("allowed");
        }, 180_000);

        it("a hidden post is read by its author alone, with the reason the teachers gave (D18)", async () => {
          const b1 = str(course("B1 Evenings — Term 1")["id"]);
          const omar = await as("Omar Benali");
          const hidden = (await omar.port.posts(b1, "class")).filter((p) => p.mine && p.hidden !== null);
          expect(hidden.map((p) => p.hidden)).toEqual([{ reason: "Off-topic" }]);
          const aylin = await as("Aylin Demir");
          expect((await aylin.port.posts(b1, "class")).some((p) => p.id === hidden[0]!.id)).toBe(false);
          expect(await refusal(aylin.client.get("report_decisions", "1"))).not.toBe("allowed");
        }, 180_000);

        it("a holder's study room: its members counted, never named, and the learner's own post", async () => {
          const aylin = await as("Aylin Demir");
          const [room] = await aylin.port.rooms();
          expect(room).toMatchObject({ name: "B1 Evenings — Room A", members: 7 });
          await aylin.port.postToRoom(room!.id, `Room ${engine}`);
          expect((await aylin.port.rooms())[0]!.posts.some((p) => p.mine && p.body === `Room ${engine}`)).toBe(true);
          expect(await (await as("Priyanka Rao")).port.rooms()).toEqual([]);
        }, 180_000);

        /** The sample's work is due on its Thursday: from Friday to Monday it is closed, so it is given two more days from now. */
        const stillOpen = async () => {
          const owner = await at.port("owner");
          const row = (await owner.rows("assignments")).find((x) => x["title"] === "A complaint e-mail")!;
          await owner.update("assignments", row["id"], { due_at: new Date(Date.now() + 2 * 86_400_000).toISOString() });
        };

        it("a holder's work: the brief, a draft saved, then handed in; the course is Adminium's copy; someone else reads no brief", async () => {
          await stillOpen();
          const aylin = await as("Aylin Demir");
          const item = (await aylin.port.workList()).find((w) => w.kind === "work" && w.title === "A complaint e-mail")!;
          expect(item).toBeDefined();
          expect((await aylin.port.work(item.id)).courseTitle).toBe("B1 Evenings — Term 1");
          await aylin.port.saveDraft(item.id, "Dear Sir or Madam,");
          expect(await aylin.port.handIn(item.id, "Dear Sir or Madam, I write to complain.", [])).toEqual({ late: false });
          const mine = (await aylin.client.list<Row>("submissions", { limit: 50 })).data.find((x) => str(x["assignment_id"]) === item.id)!;
          expect(mine).toMatchObject({ state: "handed_in" });
          expect(str(mine["course_id"])).toBe(str(course("B1 Evenings — Term 1")["id"]));
          expect(await refusal((await as("Priyanka Rao")).port.work(item.id))).not.toBe("allowed");
        }, 180_000);

        it("a row a person names is one they may read: another course's work, room or post is refused, to a student and to a guardian (floor 0.4.12)", async () => {
          const owner = await at.port("owner");
          const aylin = await as("Aylin Demir");
          const carla = await as("Carla Santos");
          const b1 = str(course("B1 Evenings — Term 1")["id"]);
          const readBy = async (l: Learner, table: string): Promise<Row[]> => (await l.client.list<Row>(table, { limit: 200 }).catch(() => ({ data: [] as Row[] }))).data;
          const hers = await readBy(aylin, "assignments");
          const unseen = (await owner.rows("assignments")).find((a) => str(a["course_id"]) !== b1 && !hers.some((h) => str(h["id"]) === str(a["id"])))!;
          expect(unseen, "work of a course Aylin does not hold").toBeDefined();
          const until = new Date(Date.now() + 3 * 86_400_000).toISOString();
          const written = async () => Object.fromEntries(await Promise.all(["extensions", "posts", "submissions"].map(async (table) => [table, (await owner.rows(table)).length] as const)));

          // What she may name is still hers to name: more time for her own work.
          const own = hers.find((a) => a["kind"] === "work" && str(a["course_id"]) === b1)!;
          expect(await refusal(aylin.port.askExtension(str(own["id"]), until))).toBe("allowed");

          const elsewhere = str(unseen["course_id"]);
          const room = await owner.create("rooms", { course_id: elsewhere, name: `Elsewhere ${engine}` });
          const post = await owner.create("posts", { course_id: elsewhere, body: `Elsewhere ${engine}`, staff_author: owner.me().id });
          const sub = (await readBy(aylin, "submissions")).find((x) => str(x["assignment_id"]) === str(own["id"]))!;
          expect(sub, "Aylin's own hand-in").toBeDefined();
          const before = await written();
          expect(await refusal(aylin.client.create("extensions", { assignment_id: unseen["id"], until }))).not.toBe("allowed");
          expect(await refusal(aylin.client.create("submissions", { assignment_id: unseen["id"], body: "Hi", state: "draft" }))).not.toBe("allowed");
          expect(await refusal(aylin.client.update("submissions", str(sub["id"]), { assignment_id: unseen["id"] }))).not.toBe("allowed");
          expect(await refusal(aylin.client.create("posts#mine", { course_id: b1, room_id: room["id"], body: "Hi" }))).not.toBe("allowed");
          expect(await refusal(aylin.client.create("posts#mine", { course_id: b1, parent_id: post["id"], body: "Hi" }))).not.toBe("allowed");
          // Carla holds no course: Leo's work is his, and she writes nothing under it.
          const leoWork = (await owner.rows("assignments")).find((a) => str(a["course_id"]) === str(course("Teen B1 — 2026/27")["id"])) ?? own;
          expect(await refusal(carla.client.create("extensions", { assignment_id: leoWork["id"], until }))).not.toBe("allowed");
          expect(await refusal(carla.client.create("submissions", { assignment_id: leoWork["id"], body: "Hi", state: "draft" }))).not.toBe("allowed");
          expect(await refusal(carla.client.create("posts#mine", { course_id: leoWork["course_id"], body: "Hi" }))).not.toBe("allowed");
          expect(await written()).toEqual(before);
          expect(str((await owner.rows("submissions")).find((x) => str(x["id"]) === str(sub["id"]))!["assignment_id"])).toBe(str(own["id"]));
        }, 180_000);

        it("a hand-in's files: uploaded, kept beside new ones, read back by their owner alone (LA50)", async () => {
          await stillOpen();
          const aylin = await as("Aylin Demir");
          const item = (await aylin.port.workList()).find((w) => w.kind === "work" && w.title === "A complaint e-mail")!;
          const pdf = (name: string) => new File([`%PDF-1.4\n% ${name}\n`], name, { type: "application/pdf" });
          // One file with the hand-in, a second with the next: the first stays with it.
          const mine = async () => (await aylin.client.list<Row>("submissions", { limit: 50 })).data.find((x) => str(x["assignment_id"]) === item.id)!;
          await aylin.port.handIn(item.id, "Dear Sir or Madam, I write to complain.", [pdf("letter.pdf")]);
          expect(((await mine())["files"] as unknown[]).length).toBe(1);
          await aylin.port.handIn(item.id, "Dear Sir or Madam, I write to complain. Attached: my notes.", [pdf("notes.pdf")]);
          const files = (await mine())["files"] as { id: string; name?: string }[];
          expect(files).toHaveLength(2);
          expect((await aylin.port.work(item.id)).submission!.files).toHaveLength(2);
          const priyanka = await as("Priyanka Rao");
          expect(await refusal(priyanka.client.update("submissions", str((await mine())["id"]), { files: [files[0]!.id] }))).not.toBe("allowed");
        }, 180_000);

        it("peer review: feedback on the work given, once, never on someone else's review", async () => {
          const aylin = await as("Aylin Demir");
          const peer = (await aylin.port.workList()).find((w) => w.kind === "peer")!;
          const view = await aylin.port.peerReview(peer.id);
          expect(view.items).toHaveLength(2);
          // The sample's Aylin sent one already: the other is hers to send.
          const sent = view.items.find((i) => i.sent)!;
          const todo = view.items.find((i) => !i.sent)!;
          expect(await refusal((await as("Priyanka Rao")).client.create("peer_reviews", { peer_assignment_id: todo.id, feedback: "x" }))).not.toBe("allowed");
          await aylin.port.sendFeedback(todo.id, ["Yes"], "More examples.");
          expect((await aylin.port.peerReview(peer.id)).items.every((i) => i.sent)).toBe(true);
          expect(await refusal(aylin.port.sendFeedback(sent.id, ["Yes"], "Again"))).not.toBe("allowed");
        }, 180_000);
      });

      describe("the enrol door (LA36)", () => {
        it("free on a free course opens it; free on a paid one, and a credit of a test membership, are refused", async () => {
          const priyanka = await as("Priyanka Rao");
          const spanish = str(course("Spanish Starter")["id"]);
          expect(await priyanka.port.enrol({ way: "free", courseId: spanish })).toEqual({ kind: "opened", courseId: spanish });
          const held = new Set((await priyanka.client.list<Row>("lessons", { limit: 200 })).data.map((l) => str(l["course_id"])));
          expect(held.has(spanish)).toBe(true);
          // Asked again: answered, not written twice.
          expect(await priyanka.port.enrol({ way: "free", courseId: spanish })).toEqual({ kind: "opened", courseId: spanish });
          expect(await refusal(priyanka.port.enrol({ way: "free", courseId: str(course("Café Portuguese")["id"]) }))).not.toBe("allowed");
          const owner = await at.port("owner");
          const priyankaId = str((await owner.rows("people")).find((p) => p["name"] === "Priyanka Rao")!["id"]);
          const membership = (await owner.rows("memberships")).find((m) => str(m["person_id"]) === priyankaId)!;
          expect(await refusal(priyanka.port.enrol({ way: "credit", courseId: str(course("Meetings in English")["id"]), membershipId: str(membership["id"]) }))).not.toBe("allowed");
        }, 180_000);
      });

      describe("S4 Join: the terms go with the start", () => {
        it("a learner who ticks the terms joins; a start without them is refused, and nothing is written", async () => {
          // A rehearsal (the owner manages payments): the provider's page is the test service's, and the membership a test one.
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
          const table = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!;
          ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["provider", "link"] } }));
          const rehearsing: School = {
            key: school.key,
            fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
              const headers = new Headers(init.headers);
              for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
              return school.fetch(input, { ...init, headers });
            }) as typeof fetch,
          };
          const owner = await at.port("owner");
          const samir = await signIn(at, rehearsing, await reachable(at, "Samir Haddad"));
          const samirId = str((await owner.rows("people")).find((p) => p["name"] === "Samir Haddad")!["id"]);
          const plan = str((await owner.rows("membership_plans")).find((p) => p["name"] === "Library")!["id"]);
          const his = async () => (await owner.rows("memberships")).filter((m) => str(m["person_id"]) === samirId);
          expect(await his()).toEqual([]);
          // No tick: the app makes no call (S4 draws Join disabled), and a start sent without the terms is refused.
          expect(await refusal(samir.client.memberships.start({ plan, way: "provider", locale: "en-US" }))).toBe(400);
          expect(await his()).toEqual([]);
          // Ticked: Join goes through the learner's port with the terms' published version, and the membership keeps it.
          const version = String((await samir.client.legal()).version);
          await samir.port.joinPlan(plan, "en-US", { terms: true, earlyStart: true });
          const [joined] = await his();
          expect(joined, "Samir's membership").toBeDefined();
          expect(str(joined!["legal_version"])).toBe(version);
          expect(joined!["terms_accepted_at"]).toBeTruthy();
          expect([true, 1, "1"]).toContain(joined!["early_start"]);
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
        }, 180_000);
      });

      describe("LA60: a plan opens its courses through the enrol door", () => {
        it("an all-courses plan opens any course, a collection only its own, a credit plan none; a member who stops paying loses them, progress kept", async () => {
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
          const table = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number; enabled?: boolean } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!;
          if (table.settings.enabled !== true) ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["link"] } }));
          const rehearsing: School = {
            key: school.key,
            fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
              const headers = new Headers(init.headers);
              for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
              return school.fetch(input, { ...init, headers });
            }) as typeof fetch,
          };
          const owner = await at.port("owner");
          const everything = await owner.create("membership_plans", { name: "Everything", price: 25, period: "month", period_count: 1, covers: "all", content_kind: "recorded", active: true });
          const plans = await owner.rows("membership_plans");
          const work = plans.find((p) => p["name"] === "Work collection")!;
          const pick3 = plans.find((p) => p["name"] === "Pick 3")!;
          // A member of a plan, its first month paid at the desk.
          const join = async (name: string, plan: Row, n: number) => {
            const learner = await signIn(at, rehearsing, await reachable(at, name));
            const terms = await learner.client.legal();
            const started = await learner.client.memberships.start({ plan: str(plan["id"]), way: "link", legal: { version: String(terms.version), earlyStart: false } });
            const record = ok(await at.owner.get<{ data: { periods: { id: string }[] } }>(`/api/v1/payments/memberships/member?id=${encodeURIComponent(started.id)}`)).data;
            ok(await at.owner.post("/api/v1/payments/memberships/action", { id: started.id, action: "desk-payment", periodId: record.periods[0]!.id, way: "cash", reference: "", key: `la60${engine}000${String(n)}` }));
            const person = str((await owner.rows("people")).find((p) => p["name"] === name)!["id"]);
            const row = (await owner.rows("memberships")).filter((m) => str(m["person_id"]) === person).at(-1)!;
            return { learner, started, row, person };
          };
          const enrolRef = async (learner: Learner) => refFor((await learner.client.config()).refs, "enrolments", "read")!;
          const reason = async (learner: Learner, courseId: string) =>
            learner.client.enrol(await enrolRef(learner), courseId, { way: "membership" }).then(
              () => "allowed",
              (e: unknown) => `${String((e as { status?: number }).status)} ${String((e as { params?: { reason?: string } }).params?.reason)}`,
            );
          const lessonsOf = async (learner: Learner, courseId: string) => (await learner.client.list<Row>("lessons", { limit: 200 })).data.filter((l) => str(l["course_id"]) === courseId);
          const cafe = str(course("Café Portuguese")["id"]);
          const meetings = str(course("Meetings in English")["id"]);
          // All courses: Joana opens Café Portuguese with her membership, and reads its lessons.
          const a = await join("Joana Pires", everything, 1);
          expect(await a.learner.port.enrol({ way: "membership", courseId: cafe, membershipId: str(a.row["id"]) })).toEqual({ kind: "opened", courseId: cafe });
          const mine = (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === a.person && str(e["course_id"]) === cafe)!;
          expect([mine["way"], mine["written_by"], str(mine["membership_id"])]).toEqual(["membership", "membership", str(a.row["id"])]);
          const cafeLessons = await lessonsOf(a.learner, cafe);
          expect(cafeLessons.length).toBeGreaterThan(0);
          // A collection: Nuno opens Meetings in English, which his plan names, and is refused Café Portuguese.
          const b = await join("Nuno Alves", work, 2);
          expect(await b.learner.port.enrol({ way: "membership", courseId: meetings, membershipId: str(b.row["id"]) })).toEqual({ kind: "opened", courseId: meetings });
          expect(await reason(b.learner, cafe)).toBe("409 plan");
          expect(await lessonsOf(b.learner, cafe)).toEqual([]);
          // A credit plan opens nothing this way: its credits do.
          const c = await join("Carla Santos", pick3, 3);
          expect(await reason(c.learner, meetings)).toBe("409 plan");
          // Joana stops paying (her membership ended at the desk): Café Portuguese closes at once, her progress stays,
          // and the door refuses her until she is a member again.
          const lesson = cafeLessons[0]!;
          await owner.create("progress", { person_id: a.person, lesson_id: lesson["id"], seconds: 60 });
          ok(await at.owner.post("/api/v1/payments/memberships/action", { id: a.started.id, action: "cancel-now", refund: null }));
          expect(await lessonsOf(a.learner, cafe)).toEqual([]);
          expect((await owner.rows("progress")).some((p) => str(p["person_id"]) === a.person && str(p["lesson_id"]) === str(lesson["id"]))).toBe(true);
          expect(await reason(a.learner, cafe)).toBe("409 membership");
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
        }, 240_000);
      });

      describe("D36: a course paid in parts", () => {
        it("the door opens the plan of the course in parts; the first part paid opens the course; ended with parts unpaid it closes (progress kept), every part paid it is kept for good", async () => {
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
          const table = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number; enabled?: boolean; ways?: string[] } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!;
          if (table.settings.enabled !== true || !(table.settings.ways ?? []).includes("provider"))
            ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["link", "provider"] } }));
          const rehearsing: School = {
            key: school.key,
            fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
              const headers = new Headers(init.headers);
              for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
              return school.fetch(input, { ...init, headers });
            }) as typeof fetch,
          };
          const owner = await at.port("owner");
          const plans = await owner.rows("membership_plans");
          const inParts = plans.find((p) => p["parts_course_id"] != null)!;
          expect([Number(inParts["max_periods"]), inParts["covers"]]).toEqual([3, "collection"]);
          const courseId = str(inParts["parts_course_id"]);
          const offer = (await owner.rows("offers")).find((o) => str(o["course_id"]) === courseId && Number(o["parts"]) === 3)!;
          // Somebody who holds nothing of the course and is no member.
          const [people, enrolments, members] = await Promise.all(["people", "enrolments", "memberships"].map((t) => owner.rows(t)));
          const free = (p: Row) => p["minor"] !== true && p["email"] != null && !enrolments.some((e) => str(e["person_id"]) === str(p["id"]) && str(e["course_id"]) === courseId) && !members.some((m) => str(m["person_id"]) === str(p["id"]));
          const [one, two, third] = people.filter(free);
          expect(third).toBeDefined();
          // The page's door: in parts, Adminium's page for the plan's first part.
          const first = await signIn(at, rehearsing, await reachable(at, str(one!["name"])));
          const page = await first.port.enrol({ way: "buy", offerId: str(offer["id"]), parts: true, startNow: false, lang: "en-US" });
          expect(page.kind).toBe("page");
          // The first part paid (at the desk here): the course opens, an unlock of the membership's, shown on My learning.
          const joinPaid = async (who: Row, plan: Row, n: number) => {
            const learner = await signIn(at, rehearsing, await reachable(at, str(who["name"])));
            const terms = await learner.client.legal();
            const started = await learner.client.memberships.start({ plan: str(plan["id"]), way: "link", legal: { version: String(terms.version), earlyStart: false } });
            const record = ok(await at.owner.get<{ data: { periods: { id: string }[] } }>(`/api/v1/payments/memberships/member?id=${encodeURIComponent(started.id)}`)).data;
            ok(await at.owner.post("/api/v1/payments/memberships/action", { id: started.id, action: "desk-payment", periodId: record.periods[0]!.id, way: "cash", reference: "", key: `d36${engine}000${String(n)}` }));
            return { learner, started };
          };
          const lessonsOf = async (learner: Learner) =>
            (await learner.client.list<Row>("lessons", { limit: 200 }).catch((e: unknown) => ((e as { status?: number }).status === 403 ? { data: [] as Row[] } : Promise.reject(e)))).data.filter((l) => str(l["course_id"]) === courseId);
          const a = await joinPaid(two!, inParts, 1);
          const open = await until(async () => {
            const read = await lessonsOf(a.learner);
            return read.length > 0 ? read : undefined;
          }, "the course opened by the first part", 60_000, 1_000);
          expect((await a.learner.port.holdings()).find((h) => h.courseId === courseId)).toMatchObject({ way: "parts", state: "active" });
          await owner.create("progress", { person_id: two!["id"], lesson_id: open[0]!["id"], seconds: 60 });
          // It ends with parts unpaid (ended at the desk here; a missed part makes it no longer current the same way):
          // the course closes, the progress stays, and nothing keeps it.
          ok(await at.owner.post("/api/v1/payments/memberships/action", { id: a.started.id, action: "cancel-now", refund: null }));
          await until(async () => ((await lessonsOf(a.learner)).length === 0 ? true : undefined), "the course closed", 60_000, 1_000);
          expect((await owner.rows("progress")).some((p) => str(p["person_id"]) === str(two!["id"]) && str(p["lesson_id"]) === str(open[0]!["id"]))).toBe(true);
          expect((await owner.rows("enrolments")).some((e) => str(e["person_id"]) === str(two!["id"]) && str(e["course_id"]) === courseId && e["way"] === "parts")).toBe(false);
          // Every part paid (a plan of the course in one part here): ended, the course is the buyer's for good, as a
          // full purchase leaves it.
          const whole = await owner.create("membership_plans", { name: `In one part ${engine}`, price: 10, period: "month", period_count: 1, covers: "collection", content_kind: "recorded", max_periods: 1, parts_course_id: courseId, active: true });
          await owner.create("plan_courses", { plan_id: whole["id"], course_id: courseId });
          const three = third!;
          const b = await joinPaid(three, whole, 2);
          await until(async () => ((await lessonsOf(b.learner)).length > 0 ? true : undefined), "the course opened", 60_000, 1_000);
          ok(await at.owner.post("/api/v1/payments/memberships/action", { id: b.started.id, action: "cancel-now", refund: null }));
          const kept = await until(async () => (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === str(three["id"]) && str(e["course_id"]) === courseId && e["way"] === "parts"), "the course kept", 60_000, 1_000);
          expect([kept["state"], kept["written_by"]]).toEqual(["active", "membership"]);
          expect((await lessonsOf(b.learner)).length).toBe(open.length);
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
        }, 240_000);
      });

      describe("D58: an affiliate's tax details (S23)", () => {
        it("the affiliate gives them on their own row, Adminium stamps when, finance reads them; nobody else writes them", async () => {
          const ella = await as("Ella Fischer");
          expect((await ella.port.referrals())!.taxGiven).toBe(false);
          await ella.port.saveTax({ name: "Ella Fischer", country: "de", id: "DE123456789", address: "Hauptstraße 1, 10115 Berlin", business: false });
          const view = (await ella.port.referrals())!;
          expect([view.taxGiven, view.tax]).toEqual([true, { name: "Ella Fischer", country: "DE", id: "DE123456789", address: "Hauptstraße 1, 10115 Berlin", business: false }]);
          const finance = await at.port("finance");
          const row = (await finance.rows("affiliates")).find((a) => a["tax_id"] === "DE123456789")!;
          expect([row["tax_country"], str(row["tax_data_at"]) !== ""]).toEqual(["DE", true]);
          // Another learner reaches no affiliate row to write; a country that is no two letters is refused.
          const rita = await as("Rita Costa");
          const ref = refFor((await rita.client.config()).refs, "affiliates", "update");
          if (ref !== null) expect(await refusal(rita.client.update(ref, str(row["id"]), { tax_id: "X" }))).not.toBe("allowed");
          expect(await refusal(ella.port.saveTax({ name: "Ella", country: "DEU", id: "1", address: "x", business: false }))).not.toBe("allowed");
        }, 180_000);
      });

      describe("D49: the referral link (S23)", () => {
        it("the link's name is read by its code alone; the click is kept only on Allow; a purchase that names it is the affiliate's", async () => {
          const { createPublicClient } = await import("@adminiumjs/public-client");
          const { publicSource } = await import("../data/publicSource.ts");
          const { ELLA_CODE } = await import("../data/sample.ts");
          const owner = await at.port("owner");
          const ella = (await owner.rows("affiliates")).find((a) => a["code"] === ELLA_CODE)!;
          expect(ella, "the sample's affiliate keeps its code").toBeDefined();
          const clicks = async () => (await owner.rows("referrals")).filter((r) => str(r["affiliate_id"]) === str(ella["id"]));
          const before = (await clicks()).length;
          const bare = createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!;
          const visitor = publicSource(bare);
          expect(await visitor.referrer(ELLA_CODE)).toBe("Ella");
          expect(await visitor.referrer("AF-ZZZZZZZZZZ")).toBeNull();
          expect(await visitor.referrer("AF-SHORT")).toBeNull();
          // The row its code opens says only the name on the link: never her full name, her code or anyone else's row.
          const linkRef = Object.entries((await bare.config()).refs).find(([, c]) => c.expose.includes("link_name"))![0];
          const opened = (await bare.list<Row>(linkRef, { code: ELLA_CODE, limit: 5 })).data;
          expect(opened.map((r) => Object.keys(r).sort())).toEqual([["id", "link_name"]]);
          expect(opened[0]!["link_name"]).toBe("Ella F.");
          // Without its code, the entry opens no row.
          expect(await bare.list<Row>(linkRef, { limit: 5 }).then((r) => r.data.length, () => 0)).toBe(0);
          // Nothing is kept before Allow; Allow keeps one click, on the server.
          expect((await clicks()).length).toBe(before);
          await visitor.allowReferral(ELLA_CODE);
          const after = await clicks();
          expect(after.length).toBe(before + 1);
          const stranger = after.sort((a, b) => Number(b["id"]) - Number(a["id"]))[0]!;
          expect([stranger["state"], stranger["person_id"] ?? null]).toEqual(["clicked", null]);
          // At checkout the buyer's own click is named: a stranger's is out of their reach, and their own link's earns them nothing.
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
          const rehearsing: School = {
            key: school.key,
            fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
              const headers = new Headers(init.headers);
              for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
              return school.fetch(input, { ...init, headers });
            }) as typeof fetch,
          };
          const offerFor = async (name: string) => {
            const person = str((await owner.rows("people")).find((p) => p["name"] === name)!["id"]);
            const held = new Set((await owner.rows("enrolments")).filter((e) => str(e["person_id"]) === person).map((e) => str(e["course_id"])));
            return (await owner.rows("offers")).find((o) => o["state"] === "on_sale" && o["bundle"] !== true && o["seats"] !== true && Number(o["price"]) > 0 && o["course_id"] != null && !held.has(str(o["course_id"])))!;
          };
          const buyRef = async (l: Learner) => Object.entries((await l.client.config()).refs).find(([r, c]) => /purchases(_[a-z0-9]+)*$/.test(r) && c.actions.includes("create"))![0];
          const clickRef = async (l: Learner) => Object.entries((await l.client.config()).refs).find(([r, c]) => /referrals(_[a-z0-9]+)*$/.test(r) && c.actions.includes("create"))![0];
          const hugo = await signIn(at, rehearsing, await reachable(at, "Hugo Martins"));
          const offer = await offerFor("Hugo Martins");
          expect(await refusal(hugo.client.create(await buyRef(hugo), { offer_id: offer["id"], referral_id: stranger["id"] }))).not.toBe("allowed");
          const his = await hugo.client.create<Row>(await clickRef(hugo), { affiliate_id: ella["id"] });
          const mine = (await owner.rows("referrals")).find((r) => str(r["id"]) === str(his["id"]))!;
          expect([str(mine["person_id"]) !== "", Number(mine["own"])]).toEqual([true, 0]);
          const made = await hugo.client.create<Row>(await buyRef(hugo), { offer_id: offer["id"], referral_id: his["id"] });
          const row = (await owner.rows("purchases")).find((p) => str(p["id"]) === str(made["id"]))!;
          expect([str(row["referral_id"]), str(row["affiliate_id"]), str(row["affiliate_code"])]).toEqual([str(his["id"]), str(ella["id"]), ELLA_CODE]);
          // Ella through her own link: the click is kept, marked her own, and no purchase may name it (D49).
          const ellaL = await signIn(at, rehearsing, await reachable(at, "Ella Fischer"));
          const own = await ellaL.client.create<Row>(await clickRef(ellaL), { affiliate_id: ella["id"] });
          const ownRow = (await owner.rows("referrals")).find((r) => str(r["id"]) === str(own["id"]))!;
          expect([str(ownRow["person_id"]), str(ownRow["affiliate_person_id"]), Number(ownRow["own"])], JSON.stringify(ownRow)).toEqual([str(ella["person_id"]), str(ella["person_id"]), 1]);
          expect(await refusal(ellaL.client.create(await buyRef(ellaL), { offer_id: (await offerFor("Ella Fischer"))["id"], referral_id: own["id"] }))).not.toBe("allowed");
        }, 240_000);
      });

      describe("the purchase door: a course bought online, and a guardian's approve-and-pay (S5, D39)", () => {
        it("a learner buys a course at its offer's price and it opens once paid; a minor's own purchase has no pay link, the guardian's yes does", async () => {
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
          const payables = ok(await at.owner.get<{ data: { profiles: { id: string; tableName: string; enabled: boolean }[] } }>("/api/v1/payments/payables")).data.profiles;
          const purchasesPayable = payables.find((p) => /purchases$/.test(p.tableName))!;
          expect(purchasesPayable, "the app's purchases are payable").toBeDefined();
          if (!purchasesPayable.enabled) ok(await at.owner.patch(`/api/v1/payments/payables/${purchasesPayable.id}`, { enabled: true }));
          const rehearsing: School = {
            key: school.key,
            fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
              const headers = new Headers(init.headers);
              for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
              return school.fetch(input, { ...init, headers });
            }) as typeof fetch,
          };
          const owner = await at.port("owner");
          const offers = await owner.rows("offers");
          const enrolments = await owner.rows("enrolments");
          const personOf = async (name: string) => str((await owner.rows("people")).find((p) => p["name"] === name)!["id"]);
          // An offer of one course on sale, at a price, that the person holds no enrolment of.
          const offerFor = (person: string) =>
            offers.find((o) => o["state"] === "on_sale" && o["bundle"] !== true && o["seats"] !== true && Number(o["price"]) > 0 && o["course_id"] != null && !enrolments.some((e) => str(e["person_id"]) === person && str(e["course_id"]) === str(o["course_id"])))!;
          // A person who holds nothing is answered `403 PUBLIC_NOT_HOLDING`: no lesson open.
          const lessonsOf = async (learner: Learner, courseId: string) =>
            (await learner.client.list<Row>("lessons", { limit: 200 }).catch((e: unknown) => ((e as { status?: number }).status === 403 ? { data: [] as Row[] } : Promise.reject(e)))).data.filter((l) => str(l["course_id"]) === courseId);
          const buyRef = async (learner: Learner) => Object.entries((await learner.client.config()).refs).find(([r, c]) => /purchases(_[a-z0-9]+)*$/.test(r) && c.actions.includes("create"))![0];

          // Rita buys: the page names the offer, the start-now box and the legal texts; the price is the offer's.
          const rita = await signIn(at, rehearsing, await reachable(at, "Rita Costa"));
          const ritaId = await personOf("Rita Costa");
          const offer = offerFor(ritaId);
          const course = str(offer["course_id"]);
          const done = await rita.port.enrol({ way: "buy", offerId: str(offer["id"]), parts: false, startNow: true });
          expect(done.kind).toBe("page");
          const bought = (await owner.rows("purchases")).filter((p) => str(p["buyer_id"]) === ritaId && str(p["offer_id"]) === str(offer["id"])).at(-1)!;
          const rate = Number((await owner.rows("settings"))[0]!["vat_rate"] ?? 0);
          expect([Number(bought["price"]), bought["state"], bought["learner_id"] ?? null, bought["paid_at"] ?? null]).toEqual([Number(offer["price"]), "waiting", null, null]);
          expect(Math.round(Number(bought["vat"]) * 100)).toBe(Math.round((Number(offer["price"]) * rate * 100) / (100 + rate)));
          // The legal texts: none published on this install, so the page sent none and Adminium kept the newest (none).
          const legal = (await rita.client.config()).legal;
          if (legal?.version != null) expect(str(bought["legal_accepted_at"])).not.toBe("");
          expect(bought["start_now"]).not.toBeNull();
          expect(await lessonsOf(rita, course)).toEqual([]);
          // The page may not name the price, nor texts the school no longer shows.
          expect(await refusal(rita.client.create(await buyRef(rita), { offer_id: offer["id"], price: 1 }))).not.toBe("allowed");
          expect(await refusal(rita.client.create(await buyRef(rita), { offer_id: offer["id"], legal_version: "9999" }))).toBe(409);
          // Paid on the pay page: the purchase is paid, its enrolment Adminium's, and the course opens.
          await payOnDemo(at.owner, (done as { url: string }).url);
          const paid = await until(async () => {
            const row = (await owner.rows("purchases")).find((p) => p["id"] === bought["id"])!;
            return row["state"] === "paid" ? row : undefined;
          }, "the purchase paid", 60_000, 1_000);
          expect([paid["opens_way"], paid["opens_by"], str(paid["paid_at"]) !== ""]).toEqual(["paid", "payments", true]);
          const opened = await until(async () => (await owner.rows("enrolments")).find((e) => str(e["person_id"]) === ritaId && str(e["course_id"]) === course), "the enrolment", 60_000, 1_000);
          expect([opened["way"], opened["written_by"], str(opened["purchase_id"])]).toEqual(["paid", "payments", str(bought["id"])]);
          expect((await lessonsOf(rita, course)).length).toBeGreaterThan(0);

          // Leo is a minor: his own purchase is refused; he asks Carla, whose yes makes her purchase for him.
          const leo = await signIn(at, rehearsing, await reachable(at, "Leo Santos"));
          const leoId = await personOf("Leo Santos");
          const leoOffer = offerFor(leoId);
          const bought2 = (await owner.rows("purchases")).length;
          expect(await refusal(leo.client.create(await buyRef(leo), { offer_id: leoOffer["id"] }))).not.toBe("allowed");
          expect((await owner.rows("purchases")).length).toBe(bought2);
          expect(await leo.port.enrol({ way: "guardian", offerId: str(leoOffer["id"]) })).toMatchObject({ kind: "asked" });
          const approval = (await owner.rows("approvals")).filter((a) => str(a["student_id"]) === leoId && str(a["offer_id"]) === str(leoOffer["id"])).at(-1)!;
          expect(approval["state"]).toBe("waiting");
          const carla = await signIn(at, rehearsing, await reachable(at, "Carla Santos"));
          // While payments are in test mode the page takes no yes: the purchase it makes would be a real one.
          await expect(carla.port.answerApproval(str(approval["id"]), true, "en-US")).rejects.toBeInstanceOf(NotInTestMode);
          expect((await owner.rows("approvals")).find((a) => a["id"] === approval["id"])!["state"]).toBe("waiting");
          // Her yes makes her purchase for Leo; the school may take the money another way (D4).
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
          expect(await carla.port.answerApproval(str(approval["id"]), true, "en-US")).toBeNull();
          const carlaId = await personOf("Carla Santos");
          const hers = (await owner.rows("purchases")).find((p) => str(p["approval_id"]) === str(approval["id"]))!;
          expect([str(hers["buyer_id"]), str(hers["learner_id"]), Number(hers["price"])]).toEqual([carlaId, leoId, Number(leoOffer["price"])]);
          // Approved but not paid: nothing is open, and Leo can neither read Carla's purchase nor start its payment.
          expect(await lessonsOf(leo, str(leoOffer["course_id"]))).toEqual([]);
          const readRef = async (learner: Learner) => refFor((await learner.client.config()).refs, "purchases", "read")!;
          expect(await refusal(leo.client.payments.start(await readRef(leo), str(hers["id"])))).not.toBe("allowed");
          // Somebody who is not his guardian reaches neither the purchase nor the payment.
          expect(await refusal(rita.client.payments.start(await readRef(rita), str(hers["id"])))).not.toBe("allowed");
          const tables = ok(await at.owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${at.connectionId}/schema`)).model.tables;
          const purchasesTable = tables.find((tb) => /purchases$/.test(tb.name))!;
          ok(await at.callers.finance.post("/api/v1/payments/record-payment", { connectionId: at.connectionId, table: purchasesTable.id, recordId: str(hers["id"]), amount: String(hers["price"]), way: "cash", paidOn: new Date().toISOString().slice(0, 10), note: null, approvalCode: null, last4: null, key: `leo${engine}desk0000001` }));
          await until(async () => ((await lessonsOf(leo, str(leoOffer["course_id"]))).length > 0 ? true : undefined), "Leo's course, opened", 60_000, 1_000);
          expect((await owner.rows("enrolments")).find((e) => str(e["person_id"]) === leoId && str(e["course_id"]) === str(leoOffer["course_id"]))!["purchase_id"]).toEqual(hers["id"]);

          // A second ask: a stranger's answer is refused; once Carla's link to Leo has ended, so is hers.
          const second = offers.find((o) => o["state"] === "on_sale" && o["bundle"] !== true && o["seats"] !== true && Number(o["price"]) > 0 && o["course_id"] != null && o["id"] !== leoOffer["id"])!;
          await leo.port.enrol({ way: "guardian", offerId: str(second["id"]) });
          const ask2 = (await owner.rows("approvals")).filter((a) => str(a["student_id"]) === leoId && str(a["offer_id"]) === str(second["id"])).at(-1)!;
          expect(await refusal(rita.port.answerApproval(str(ask2["id"]), true, "en-US"))).not.toBe("allowed");
          const carlaLink = (await owner.rows("guardian_links")).find((l) => str(l["guardian_id"]) === carlaId && str(l["student_id"]) === leoId)!;
          await owner.update("guardian_links", carlaLink["id"], { state: "ended" });
          expect(await refusal(carla.port.answerApproval(str(ask2["id"]), true, "en-US"))).not.toBe("allowed");
          expect((await owner.rows("purchases")).some((p) => str(p["approval_id"]) === str(ask2["id"]))).toBe(false);
          ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
        }, 300_000);
      });

      it("S7's notices: a course's sent announcement reaches who holds the course, never a draft and never anyone else", async () => {
        const owner = await at.port("owner");
        const aylin = await as("Aylin Demir");
        // A course she bought (a credit of her sample membership opens only in a rehearsal).
        const held = (await aylin.port.holdings()).find((h) => h.state === "active" && (h.way === "paid" || h.way === "free" || h.way === "parts"))!;
        await owner.create("announcements", { audience: "course", course_id: held.courseId, title: "Room change", body: "Thursday's lesson moves to room 4.", sent_at: new Date(Date.now() - 60_000).toISOString() });
        await owner.create("announcements", { audience: "course", course_id: held.courseId, title: "Draft", body: "Not yet.", sent_at: null });
        const week = await aylin.port.agenda(new Date(Date.now() - 86_400_000).toISOString(), new Date(Date.now() + 7 * 86_400_000).toISOString());
        expect(week.notices.map((n) => n.from)).toContain("Room change");
        expect(week.notices.map((n) => n.from)).not.toContain("Draft");
        // Somebody who holds no course of it reads none.
        const people = await owner.rows("people");
        const outsider = people.find((p) => p["name"] === "Samir Haddad")!;
        const holders = new Set((await owner.rows("enrolments")).filter((e) => str(e["course_id"]) === held.courseId).map((e) => str(e["person_id"])));
        expect(holders.has(str(outsider["id"]))).toBe(false);
        const samir = await as("Samir Haddad");
        const ref = refFor((await samir.client.config()).refs, "announcements", "read")!;
        const seen = await samir.client.list<Row>(ref, { limit: 50 }).then((r) => r.data.map((a) => str(a["title"])), (e: unknown) => [`refused ${String((e as { status?: number }).status)}`]);
        expect(seen).not.toContain("Room change");
      });

      it("a quiz with no Forms here is unavailable through the quiz door, never served another way", async () => {
        const aylin = await as("Aylin Demir");
        const quiz = (await (await at.port("owner")).rows("assignments")).find((a) => a["kind"] === "quiz")!;
        expect(await refusal(aylin.port.startAttempt(str(quiz["id"])))).not.toBe("allowed");
      });
    });
  });
});
