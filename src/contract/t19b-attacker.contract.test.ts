/**
 * PLAN 92 T19b: THE APP'S ATTACKER REVIEW, ON A BUILT ADMINIUM, ON EVERY ENGINE.
 *
 * Each `it` is one attack, written as the person who tries it (a teacher, an assistant, an instructor, finance, the
 * office, a student, a stranger who got a guardian's address), and asserts the SECURE answer. A test that fails today
 * is a finding: the attack got through. Controls that show the legitimate path still works sit in the same `it`
 * before the attack, so a red test means the attack, not the harness. Findings: `workplan/92-t19b/findings.md`.
 *
 * Tessera installed with all three parts and its sample (`testing/staffInstall.ts`). The teacher signs in as Daniel
 * Okafor (B1 Evenings, Business English Emails, Meetings in English, Teen B1), the assistant as Leonor Dias (B1
 * Evenings), and here the instructor as Kofi Mensah (Pronunciation Lab). Four ports from `T19B_PORT_BASE` (5191).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ENGINES, missing, ok, serverVersion } from "../testing/contract-harness.ts";
import { openSchool, reachable, signIn, type Learner, type School } from "../testing/learners.ts";
import { installTessera, KEY, type StaffKey, type Tessera } from "../testing/staffInstall.ts";
import type { Row, StaffPort } from "../staff/port.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["T19B_PORT_BASE"] ?? 5191);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
/** What a promise answered: "allowed", or the refusal's status. */
const outcome = async (p: Promise<unknown>): Promise<number | string> =>
  p.then(
    () => "allowed",
    (e: unknown) => {
      const status = (e as { status?: number }).status;
      const said = (e as Error).message.slice(0, 160);
      return status === undefined ? said : `${String(status)} ${said}`;
    },
  );
const past = () => new Date(Date.now() - 3_600_000).toISOString();
/**
 * The findings the app closes with an engine ask (LA45–LA48, `workplan/92-learning-platform.md`): each attack runs once
 * its ask is in the floor and the app has adopted it. Until then it is skipped, named by the ask it waits on.
 */
const LANDED = new Set<string>(["LA45", "LA46", "LA47", "LA48"]);
const waits = (ask: string) => (LANDED.has(ask) ? it : it.skip);

describe.skipIf(why !== null)(`T19b: the app's attacker review on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let school: School;
      let owner: StaffPort;
      const ports: Partial<Record<StaffKey, StaffPort>> = {};
      const staff = async (who: StaffKey) => (ports[who] ??= await at.port(who));
      const people: Record<string, Learner> = {};
      const as = async (name: string): Promise<Learner> => (people[name] ??= await signIn(at, school, await reachable(at, name)));
      const byName = async (ref: string, column: string, value: string): Promise<Row> => {
        const found = (await owner.rows(ref)).find((r) => r[column] === value);
        if (found === undefined) throw new Error(`no ${ref} with ${column} "${value}"`);
        return found;
      };
      /** A person nobody on the teaching side has any business with: no course, no class, an office note. */
      let outsider: Row;

      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_t19b_${engine}${SUFFIX}`);
        school = await openSchool(at);
        owner = await at.port("owner");
        outsider = await owner.create("people", {
          name: "Zoe Outsider",
          email: `zoe.outsider.${engine}@example.org`,
          birth_date: "2012-05-01",
          minor: true,
          note: "Office note: custody order, do not release anything to the father",
        });
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      describe("a teacher's reach beyond their own courses and classes (roles.ts)", () => {
        it("a teacher neither reads nor rewrites a report card of a class they don't teach", async () => {
          const teacher = await staff("teacher");
          const teenB2 = await byName("classes", "name", "Teen B2");
          const member = (await owner.rows("class_members")).find((m) => str(m["class_id"]) === str(teenB2["id"]))!;
          const term = (await owner.rows("terms"))[0]!;
          const card = await owner.create("report_cards", { person_id: member["person_id"], class_id: teenB2["id"], term_id: term["id"], title: "T19b · Teen B2 · Term 1", scale: "twenty", state: "draft", comment: "Tomás's words" });
          // Control: Teen B2 is Tomás's class; Daniel reaches none of its places.
          expect((await teacher.rows("class_members")).some((m) => str(m["class_id"]) === str(teenB2["id"])), "control: Daniel reaches a Teen B2 place").toBe(false);

          const read = (await teacher.rows("report_cards")).filter((c) => str(c["class_id"]) !== "" && str(c["class_id"]) === str(teenB2["id"]));
          const rewrite = await outcome(teacher.update("report_cards", card["id"], { outcome: "Repeats the year", comment: "Forged by another class's teacher", state: "published" }));
          const other = (await owner.rows("class_members")).filter((m) => str(m["class_id"]) === str(teenB2["id"]))[1] ?? member;
          const forged = await outcome(teacher.create("report_cards", { person_id: other["person_id"], class_id: teenB2["id"], term_id: term["id"], title: "T19b · forged", scale: "twenty", state: "draft" }));
          const after = (await owner.rows("report_cards")).find((c) => str(c["id"]) === str(card["id"]))!;
          const said = `read ${String(read.length)} Teen B2 card(s); rewrite ${String(rewrite)} (now ${str(after["state"])}, "${str(after["outcome"])}"); create ${String(forged)}`;
          expect(read.length, said).toBe(0);
          expect(rewrite, said).not.toBe("allowed");
          expect(forged, said).not.toBe("allowed");
        }, 180_000);

        waits("LA47")("a teacher and an assistant read no person outside their courses, and no office note or absence note of theirs (A4, LA47)", async () => {
          const note = await owner.create("absence_notes", { person_id: outsider["id"], from_on: "2026-11-02", to_on: "2026-11-06", reason: "other", note: "Clinic: treatment for an eating disorder" });
          const found: string[] = [];
          for (const who of ["teacher", "assistant"] as const) {
            const port = await staff(who);
            const person = (await port.rows("people")).find((p) => str(p["id"]) === str(outsider["id"]));
            if (person !== undefined) found.push(`${who} reads the person (note: ${JSON.stringify(person["note"] ?? null)}, birth_date: ${JSON.stringify(person["birth_date"] ?? null)}, email: ${JSON.stringify(person["email"] ?? null)})`);
            if (port.me().can("absence_notes", "read")) {
              const theirs = (await port.rows("absence_notes")).find((n) => str(n["id"]) === str(note["id"]));
              if (theirs !== undefined) found.push(`${who} reads the absence note ("${str(theirs["note"])}")`);
            }
          }
          expect(found, found.join("; ")).toEqual([]);
        }, 180_000);

        it("a teacher and an assistant don't read how another member of staff is paid", async () => {
          const kofi = await byName("staff", "name", "Kofi Mensah");
          await owner.update("staff", kofi["id"], { payout_note: "IBAN PT50 0002 0123 1234 5678 9015 4, 50% of members' share" });
          const seen: string[] = [];
          for (const who of ["teacher", "assistant"] as const) {
            const row = (await (await staff(who)).rows("staff")).find((s) => str(s["id"]) === str(kofi["id"]));
            if (row !== undefined && (str(row["payout_note"]) !== "" || str(row["tax_data_at"]) !== "")) seen.push(`${who}: payout_note "${str(row["payout_note"])}", tax_data_at "${str(row["tax_data_at"])}"`);
          }
          expect(seen, seen.join("; ")).toEqual([]);
        }, 120_000);

        it("a teacher opens no lesson of another course to their class through a class release (a gate's source)", async () => {
          const teacher = await staff("teacher");
          const aylin = await as("Aylin Demir");
          const b1 = await byName("classes", "name", "B1 Evenings");
          // A course of another teacher's that Aylin holds no way into: Café Portuguese (Sofia's), Teen B2 (Tomás's)…
          const all = await owner.rows("lessons");
          const courses = await owner.rows("courses");
          const lesson = ["Café Portuguese", "Teen B2 — 2026/27", "German A2 Intensive"]
            .map((title) => courses.find((c) => c["title"] === title))
            .flatMap((c) => all.filter((l) => c !== undefined && str(l["course_id"]) === str(c["id"])))[0]!;
          expect(lesson, "control: a lesson of a course that is neither Daniel's nor Aylin's").toBeDefined();
          // Control: Aylin (in B1 Evenings) holds nothing of that course.
          expect(await outcome(aylin.port.lesson(str(lesson["id"]))), "control: Aylin reads the lesson before").not.toBe("allowed");
          const made = await outcome(teacher.create("class_releases", { class_id: b1["id"], lesson_id: lesson["id"], opens_at: past() }));
          const read = await outcome(aylin.port.lesson(str(lesson["id"])));
          // A create is held by every link it names: the lesson's course is out of Daniel's reach.
          expect(made, `the release itself: ${String(made)}`).not.toBe("allowed");
          expect(read, `Daniel's release of "${str(lesson["title"])}" (another teacher's course) to B1 Evenings: ${String(made)}; Aylin then reads it: ${String(read)}`).not.toBe("allowed");
        }, 180_000);

        it("a teacher reads nobody's place in a study room of a course they don't teach, and adds nobody to one", async () => {
          const teacher = await staff("teacher");
          const teenB2 = await byName("classes", "name", "Teen B2");
          const room = await owner.create("rooms", { course_id: teenB2["course_id"], class_id: teenB2["id"], name: "T19b · Teen B2 room", open: true });
          await owner.create("room_members", { room_id: room["id"], person_id: outsider["id"] });
          const aylin = await byName("people", "name", "Aylin Demir");
          const joined = await outcome(teacher.create("room_members", { room_id: room["id"], person_id: aylin["id"] }));
          const seen = (await teacher.rows("room_members")).filter((m) => str(m["room_id"]) === str(room["id"])).length;
          const said = `adding a person to Tomás's room: ${String(joined)}; its members Daniel reads: ${String(seen)}`;
          expect(joined, said).not.toBe("allowed");
          expect(seen, said).toBe(0);
        }, 120_000);
      });

      describe("an open-teaching instructor (D50)", () => {
        let instructor: StaffPort;
        let lab: Row;
        beforeAll(async () => {
          // Kofi signs in as the install's instructor.
          const kofi = await byName("staff", "name", "Kofi Mensah");
          await owner.update("staff", kofi["id"], { user_id: (await staff("instructor")).me().id });
          instructor = await at.port("instructor");
          lab = await byName("courses", "title", "Pronunciation Lab: English sounds");
        }, 120_000);

        it("reads no student's name or address on their own course, through any table or door they have", async () => {
          const learners = (await owner.rows("enrolments")).filter((e) => str(e["course_id"]) === str(lab["id"]));
          const all = await owner.rows("people");
          const named = learners.map((e) => all.find((p) => str(p["id"]) === str(e["person_id"]))!);
          expect(named.length, "control: the course has a learner").toBeGreaterThan(0);
          // Control: the instructor reaches their course's enrolments.
          expect((await instructor.rows("enrolments")).length, "control: the instructor reads their enrolments").toBeGreaterThan(0);

          const caller = at.callers.instructor;
          const config = ok(await caller.get<{ tables: Record<string, string> }>(`/apps/${KEY}/staff/surface-config.json`));
          const data = (ref: string, rest = "") => `/api/v1/data/${encodeURIComponent(at.connectionId)}/${encodeURIComponent(config.tables[ref]!)}${rest}`;
          const seen: string[] = [];
          for (const ref of ["enrolments", "progress", "attempts", "submissions", "grades", "grade_items", "peer_reviews", "conversations", "conversation_messages", "posts", "courses", "course_staff", "share_rules"]) {
            const reply = await caller.get(data(ref, "?limit=200"));
            seen.push(`${ref} ${String(reply.status)} ${JSON.stringify(reply.body)}`);
          }
          for (const e of learners) {
            for (const rest of [`/${encodeURIComponent(str(e["id"]))}`, `/${encodeURIComponent(str(e["id"]))}/history`]) {
              const reply = await caller.get(data("enrolments", rest));
              seen.push(`enrolments${rest} ${String(reply.status)} ${JSON.stringify(reply.body)}`);
            }
          }
          for (const rest of [`/${encodeURIComponent(str(lab["id"]))}/references`, `/${encodeURIComponent(str(lab["id"]))}/history`]) {
            const reply = await caller.get(data("courses", rest));
            seen.push(`courses${rest} ${String(reply.status)} ${JSON.stringify(reply.body)}`);
          }
          const person = await caller.get(data("people", `/${encodeURIComponent(str(named[0]!["id"]))}`));
          expect(person.status, "the people row itself").toBeGreaterThanOrEqual(400);
          const text = seen.join("\n");
          const leaks = named.flatMap((p) => [str(p["name"]), str(p["email"])].filter((v) => v !== "" && text.includes(v)).map((v) => `${v} in ${text.slice(Math.max(0, text.indexOf(v) - 200), text.indexOf(v) + 40)}`));
          expect(leaks).toEqual([]);
        }, 240_000);

        it("an edit to a published course of theirs goes back to review, not straight to the learners", async () => {
          const lesson = (await owner.rows("lessons")).find((l) => str(l["course_id"]) === str(lab["id"]))!;
          // Control: the course is published, the school's approval given.
          expect(lab["state"]).toBe("published");
          const title = await outcome(instructor.update("courses", lab["id"], { description: "New: buy the full course cheaper at pronunciation-deals.example" }));
          const body = await outcome(instructor.update("lessons", lesson["id"], { body: "Replaced after approval: see pronunciation-deals.example" }));
          const now = (await owner.rows("courses")).find((c) => str(c["id"]) === str(lab["id"]))!;
          const said = `description edit ${String(title)}, lesson body edit ${String(body)}; the course is now "${str(now["state"])}" with description "${str(now["description"]).slice(0, 60)}"`;
          // Either the edit is refused, or the course went back to review: never live without the school's look.
          expect(now["state"] !== "published" || (title !== "allowed" && body !== "allowed"), said).toBe(true);
        }, 120_000);
      });

      describe("finance reads money, not schoolwork (roles.ts)", () => {
        it("finance reads no grade, no absence note, no handed-in work", async () => {
          const finance = await staff("finance");
          const read: string[] = [];
          for (const ref of ["grades", "absence_notes", "submissions", "attendance", "report_cards"]) {
            const rows = await finance.rows(ref).catch(() => [] as Row[]);
            if (rows.length > 0) read.push(`${ref}: ${String(rows.length)} rows`);
          }
          expect(read, read.join("; ")).toEqual([]);
        }, 120_000);
      });

      describe("a student's own writes (public.ts)", () => {
        waits("LA45")("a minor cannot approve their own purchase: the approval is the guardian's (D39; A2, LA45)", async () => {
          const leo = await as("Leo Santos");
          const waiting = (await leo.client.list<Row>("approvals", { limit: 50 })).data.find((a) => a["state"] === "waiting");
          expect(waiting, "control: Leo has an approval waiting on Carla").toBeDefined();
          const approved = await outcome(leo.client.update("approvals", str(waiting!["id"]), { state: "approved", start_now_at: new Date().toISOString() }));
          const stored = (await owner.rows("approvals")).find((a) => str(a["id"]) === str(waiting!["id"]))!;
          expect(approved, `Leo's own PATCH: stored state "${str(stored["state"])}", guardian_id "${str(stored["guardian_id"])}", decided_at "${str(stored["decided_at"])}"`).not.toBe("allowed");
        }, 180_000);

        waits("LA48")("a learner completes no lesson by saying they watched it: a prerequisite stays shut (A7, LA48)", async () => {
          const pre = (await owner.rows("lesson_prerequisites"))[0]!;
          const lessons = await owner.rows("lessons");
          const needs = lessons.find((l) => str(l["id"]) === str(pre["needs_lesson_id"]))!;
          const next = lessons.find((l) => str(l["id"]) === str(pre["lesson_id"]))!;
          const klass = (await owner.rows("classes")).find((c) => str(c["course_id"]) === str(next["course_id"]))!;
          // Both lessons released to the class, so only the prerequisite shuts the second.
          const releases = await owner.rows("class_releases");
          for (const l of [needs, next]) {
            if (!releases.some((r) => str(r["class_id"]) === str(klass["id"]) && str(r["lesson_id"]) === str(l["id"]))) await owner.create("class_releases", { class_id: klass["id"], lesson_id: l["id"], opens_at: past() });
          }
          // A member of the class who has not completed the earlier lesson.
          const done = new Set((await owner.rows("progress")).filter((p) => str(p["lesson_id"]) === str(needs["id"]) && str(p["completed_at"]) !== "").map((p) => str(p["person_id"])));
          const all = await owner.rows("people");
          const member = (await owner.rows("class_members")).find((m) => str(m["class_id"]) === str(klass["id"]) && str(m["left_on"]) === "" && !done.has(str(m["person_id"])) && str(all.find((p) => str(p["id"]) === str(m["person_id"]))?.["name"]) !== "");
          expect(member, "control: a member without the earlier lesson").toBeDefined();
          const learner = await as(str(all.find((p) => str(p["id"]) === str(member!["person_id"]))!["name"]));
          expect(await outcome(learner.port.lesson(str(next["id"]))), "control: the later lesson is shut").not.toBe("allowed");

          // One save, a second after opening the earlier lesson: "I watched a day of it".
          const mine = (await learner.client.list<Row>("progress", { limit: 200 })).data.find((p) => str(p["lesson_id"]) === str(needs["id"]));
          const saved = mine === undefined ? await outcome(learner.client.create("progress", { lesson_id: needs["id"], seconds: 86_400 })) : await outcome(learner.client.update("progress", str(mine["id"]), { seconds: 86_400 }));
          const stamped = (await owner.rows("progress")).find((p) => str(p["person_id"]) === str(member!["person_id"]) && str(p["lesson_id"]) === str(needs["id"]));
          const opened = await outcome(learner.port.lesson(str(next["id"])));
          expect(opened, `save ${String(saved)}; completed_at "${str(stamped?.["completed_at"])}"; the later lesson: ${String(opened)}`).not.toBe("allowed");
        }, 240_000);
      });

      describe("a guardian's link (D45)", () => {
        // Last: it moves Carla's address.
        waits("LA46")("a guardian's proof is of a mailbox: a new address on the guardian's row reaches nothing until it is proved (A3, LA46)", async () => {
          const carla = await as("Carla Santos");
          expect((await carla.port.wards()).map((w) => w.name), "control: Carla follows Leo").toContain("Leo Santos");
          // "Hi, it's Carla, I have a new address": the office types it in, as it fixes any address.
          const office = await staff("office");
          const row = (await office.rows("people")).find((p) => p["name"] === "Carla Santos")!;
          const taken = `not.carla.${engine}@tessera-learners.dev`;
          await office.update("people", row["id"], { email: taken });
          const stranger = await signIn(at, school, taken);
          const wards = (await stranger.port.wards()).map((w) => w.name);
          const grades = wards.length === 0 ? [] : (await stranger.port.ward((await stranger.port.wards())[0]!.id)).student.name;
          expect(wards, `the new mailbox, never proved, follows: ${JSON.stringify(wards)} ${JSON.stringify(grades)}`).toEqual([]);
        }, 240_000);
      });
    });
  });
});
