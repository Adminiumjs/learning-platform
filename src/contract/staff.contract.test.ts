/**
 * THE STAFF SCREENS' WRITES ON A BUILT ADMINIUM, ON EVERY ENGINE (plan 92 T16, slice by slice).
 *
 * Tessera installed with all three parts and its sample (`testing/staffInstall.ts`); the owner and a member of staff
 * in each of the office, finance, head and instructor roles, each signed in to the app's own screens and using the
 * same staff port the screens use (`liveStaff`), through their own session. Each screen's slice adds its writes here:
 * what the role may do lands in the table, what it may not is refused by the server.
 *
 * Runs where `contract.test.ts` runs; four ports from `STAFF_PORT_BASE` (4991).
 */
import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { figuresFromRows } from "../reports/o8.ts";
import { closePlan, closeYear, loadProgrammes, newProgramme } from "../screens/staff/Programmes.tsx";
import { cardOf, draftFromGradebook, linesOf, loadCards, publish, saveComments } from "../screens/staff/ReportCards.tsx";
import { addChange, addHolidays, loadTimetable } from "../screens/staff/Timetable.tsx";
import { loadMemberships, movePrice, savePlan } from "../screens/staff/Memberships.tsx";
import { handOver, handOverPlan, inviteStaff, loadInstructors, review } from "../screens/staff/Instructors.tsx";
import { askMore, confirmLink, decide, enrol, importStudents, loadAdmissions } from "../screens/staff/Admissions.tsx";
import { currentTerm, scopeFor } from "../screens/staff/Reports.tsx";
import { formOf, patchOf } from "../screens/staff/Settings.tsx";
import { dayIn } from "../staff/format.ts";
import { saveStep, type StepInput } from "../screens/staff/SetUp.tsx";
import { Caller, ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { addItem, bookOf, cellKey, coursesFor, loadBook, saveMarks, saveWeights } from "../screens/staff/Gradebook.tsx";
import { ALL_COURSES, issuedFor, loadCertificates, revoke, saveCourseCertificate } from "../screens/staff/Certificates.tsx";
import { assignReviewers, loadPeer, peerOf, savePeerSettings } from "../screens/staff/Peer.tsx";
import { wallIn } from "../staff/format.ts";
import { addRecording, loadRecordings, recordingsOf } from "../screens/staff/Recordings.tsx";
import { coursesOf, endBundle, saveBundle } from "../screens/staff/Bundles.tsx";
import { loadCourseSource } from "../screens/staff/CourseIO.tsx";
import { affiliateLines, loadAffiliates, moveAffiliate, setRate } from "../screens/staff/Affiliates.tsx";
import { exportZip, planImport, writeImport } from "../lib/course-io/format.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";
import type { Row } from "../staff/port.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["STAFF_PORT_BASE"] ?? 4991);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");

describe.skipIf(why !== null)(`the staff screens on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_staff_${engine}${SUFFIX}`);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("the shell: each person's role, from Adminium's own", async () => {
        const roles = await Promise.all((["owner", "office", "finance", "head", "instructor"] as const).map(async (who) => (await at.port(who)).me().role));
        expect(roles).toEqual(["owner", "office", "finance", "head", "instructor"]);
        const office = (await at.port("office")).me();
        expect(office.roleName).toBe("School office");
        expect([office.can("people", "update"), office.can("settings", "update"), office.can("payments", "update")]).toEqual([true, false, false]);
      });

      it("rows read the same on every engine (numbers, yes/no, days)", async () => {
        const port = await at.port("finance");
        const pay = (await port.rows("payments"))[0]!;
        expect(typeof pay["amount"]).toBe("number");
        const term = (await (await at.port("office")).rows("terms"))[0]!;
        expect(String(term["starts_on"])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const course = (await (await at.port("owner")).rows("courses"))[0]!;
        expect(typeof course["open"]).toBe("boolean");
      });

      describe("O11 set-up", () => {
        const input = (settings: Record<string, unknown> | null, over: Partial<StepInput> = {}): StepInput => ({
          parts: { creator: true, academy: true, school: true },
          form: { name: "Tessera Lisboa", country: "PT", zone: "Europe/Lisbon", currency: "EUR", minimumAge: "16", ageOfMajority: "18", signUp: "anybody" },
          course: { title: `Set-up course ${engine}`, kind: "recorded", way: "paid" },
          settings,
          made: null,
          ...over,
        });

        it("the owner's school details land in the settings row", async () => {
          const port = await at.port("owner");
          const [row] = await port.rows("settings");
          await saveStep(port, 2, input(row!, { form: { ...input(null).form, minimumAge: "17" } }), t);
          expect((await port.rows("settings"))[0]).toMatchObject({ school_name: "Tessera Lisboa", minimum_age: 17, country: "PT" });
        });

        it("the owner's first course, and its draft offer", async () => {
          const port = await at.port("owner");
          expect(await saveStep(port, 3, input(null), t)).toEqual({ made: `Set-up course ${engine}` });
          const course = (await port.rows("courses")).find((c) => c["title"] === `Set-up course ${engine}`)!;
          expect(course).toMatchObject({ kind: "recorded", free_signup: false, state: "draft" });
          expect((await port.rows("offers")).find((o) => o["course_id"] === course["id"])).toMatchObject({ state: "draft", price: 0 });
        });

        it("the owner switches a part off and on again", async () => {
          const port = await at.port("owner");
          await saveStep(port, 1, input(null, { parts: { creator: true, academy: true, school: false } }), t);
          expect((await at.port("owner")).modules()).toMatchObject({ creator: true, academy: true, school: false });
          await saveStep(port, 1, input(null), t);
          expect((await at.port("owner")).modules()).toMatchObject({ creator: true, academy: true, school: true });
        });

        it("the office is refused the school's settings and the parts", async () => {
          const port = await at.port("office");
          const [row] = await port.rows("settings");
          await expect(saveStep(port, 2, input(row!), t)).rejects.toThrow();
          await expect(port.setPart("school", false)).rejects.toThrow();
          expect((await at.port("owner")).modules()["school"]).toBe(true);
        });
      });

      describe("O3 import (LA11)", () => {
        const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
        it("the office brings in a file of students, each invited once with their link, and what each owns by the course's code", async () => {
          const office = await at.port("office");
          const now = new Date().toISOString();
          const course = (await office.rows("courses")).find((c) => typeof c["code"] === "string" && c["code"] !== "")!;
          const known = (await office.rows("people")).find((p) => typeof p["email"] === "string" && p["email"] !== "")!;
          const email = `import.${engine}@example.com`;
          const students = `name,email,language\nImported Student,${email},pt-PT\n${str(known["name"])},${str(known["email"])},en-US\n`;
          const owns = `email,course\n${email},${str(course["code"])}\n${email},NO-SUCH-COURSE\n`;
          // The dry run: both students ready; nobody owns anything yet, as the new one is not here.
          const dry = await importStudents(office, students, "", false, now);
          expect([dry.people?.total, dry.people?.valid]).toEqual([2, 2]);
          const done = await importStudents(office, students, "", true, now);
          expect(done.people?.done).toMatchObject({ inserted: 1 });
          const person = (await office.rows("people")).find((p) => p["email"] === email)!;
          expect([person["name"], person["state"]]).toEqual(["Imported Student", "invited"]);
          // One invitation, to the new student only: the one already here is left as they are.
          // (The producers run after the write commits.)
          const owner = await at.port("owner");
          expect(done.invited).toBe(1);
          let invites: Row[] = [];
          for (let n = 0; n < 40 && invites.length === 0; n += 1) {
            invites = (await owner.rows("outbox")).filter((m) => m["kind"] === "student_invite");
            if (invites.length === 0) await new Promise((r) => setTimeout(r, 250));
          }
          // Sent by Adminium's import itself (LA66), once: nothing else stamps the student afterwards.
          await new Promise((r) => setTimeout(r, 2_000));
          invites = (await owner.rows("outbox")).filter((m) => m["kind"] === "student_invite");
          expect(invites.map((m) => str(m["person_id"]))).toEqual([str(person["id"])]);
          // What each owns: the course by its code; a code that names no course refuses its line, saying so.
          const owned = await importStudents(office, "", owns, true, now);
          expect([owned.owns?.valid, owned.owns?.invalid, owned.owns?.done?.inserted]).toEqual([1, 1, 1]);
          expect(owned.owns?.issues.map((i) => `${i.value} ${i.message}`).join(" ")).toContain("NO-SUCH-COURSE");
          const enrolment = (await office.rows("enrolments")).find((e) => str(e["person_id"]) === str(person["id"]))!;
          expect([str(enrolment["course_id"]), enrolment["way"], enrolment["state"]]).toEqual([str(course["id"]), "import", "active"]);
          // A teacher brings in nobody.
          const teacher = await at.port("teacher");
          await expect(importStudents(teacher, students, "", false, now)).rejects.toThrow();
        }, 240_000);
      });

      describe("O9 school settings", () => {
        it("the owner saves the pass marks, the grace, the sign-in limits; they read back on this engine", async () => {
          const port = await at.port("owner");
          const [row] = await port.rows("settings");
          expect(row).toMatchObject({ academy_pass: 60, school_pass: 10, grace_days: 0 });
          const { patch, problem } = patchOf(row!, { ...formOf(row!), academy_pass: "65", school_pass: "12", grace_days: "2", idle_days: "5", release_day: "tue" }, t);
          expect(problem).toBeNull();
          await port.update("settings", row!["id"], patch);
          expect((await (await at.port("owner")).rows("settings"))[0]).toMatchObject({ academy_pass: 65, school_pass: 12, grace_days: 2, idle_days: 5, release_day: "tue" });
        });
        it("the head and the office are refused", async () => {
          for (const who of ["head", "office"] as const) {
            const port = await at.port(who);
            const [row] = await port.rows("settings");
            await expect(port.update("settings", row!["id"], { grace_days: 9 })).rejects.toThrow();
          }
        });
      });

      describe("T7, the office's morning summary (LA51)", () => {
        it("installs as a rule by the clock, its digest of every row the office reaches, owned by nobody", async () => {
          const all = JSON.stringify(ok(await at.owner.get<unknown>("/api/v1/automations")));
          expect(all).toContain("learning-platform-office-day");
          expect(all).toContain('"reach":"readable"');
          expect(all).not.toMatch(/"reach":"readable"[^}]*"owner"/);
        });
      });

      describe("O8 reports", () => {
        it("each role that has Reports gets the engine's figures through the screen's port", async () => {
          const owner = await at.port("owner");
          const all: Record<string, Record<string, unknown>[]> = {};
          for (const ref of ["terms", "classes", "sessions", "settings", "courses", "payments", "enrolments", "attendance", "grades"]) all[ref] = await owner.rows(ref);
          const data = { terms: all["terms"]!, classes: all["classes"]!, sessions: all["sessions"]!, settings: all["settings"]![0]! };
          const today = owner.today();
          const scope = scopeFor(currentTerm(data.terms, "2026-10-13")!, data, today, null);
          const expected = figuresFromRows({ ...scope, connectionId: at.connectionId, table: (r) => r }, all, (v) => (v === null || v === undefined ? null : String(v).length === 10 ? String(v) : dayIn(String(v), owner.zone())));
          for (const who of ["owner", "office", "finance", "head"] as const) expect(await (await at.port(who)).reports(scope), who).toEqual(expected);
        });
      });

      describe("O3 admissions, as the office", () => {
        it("the office's check makes Maya's link active, and keeps how, never the code", async () => {
          const port = await at.port("office");
          const d = await loadAdmissions(port);
          const rita = d.people.find((p) => p["name"] === "Rita Costa")!;
          const link = d.links.find((l) => l["guardian_id"] === rita["id"])!;
          await confirmLink(port, link, "letter", "K7P-29Q", t);
          const row = (await port.rows("guardian_links")).find((l) => l["id"] === link["id"])!;
          expect(row).toMatchObject({ state: "active", office_check: "code on a letter" });
          expect(row["office_confirmed_at"]).not.toBeNull();
          expect(JSON.stringify(row)).not.toContain("K7P");
        });
        it("enrols with an outside payment, invites someone new, and the engine keeps both", async () => {
          const port = await at.port("office");
          const d = await loadAdmissions(port);
          const samir = d.people.find((p) => p["name"] === "Samir Haddad")!;
          const b1 = d.classes.find((c) => c["name"] === "B1 Evenings")!;
          const r = await enrol(port, d, { personId: String(samir["id"]), name: "", email: "", classId: String(b1["id"]), paid: "bank", amount: "420" }, t);
          expect(r.payment).toMatchObject({ method: "bank" });
          expect(Number(r.payment!["amount"])).toBe(420);
          expect(r.enrolment).toMatchObject({ way: "office", state: "active" });
          const n = await enrol(port, await loadAdmissions(port), { personId: null, name: "Nuno Reis", email: "nuno.reis@example.com", classId: String(b1["id"]), paid: "none", amount: "" }, t);
          expect(n.person).toMatchObject({ state: "invited" });
          // Enrolled once: the engine's unique (person, course) and the screen's check agree.
          await expect(enrol(port, await loadAdmissions(port), { personId: String(samir["id"]), name: "", email: "", classId: String(b1["id"]), paid: "none", amount: "" }, t)).rejects.toThrow("already enrolled");
        });
        it("decides an application and asks the applicant in a conversation", async () => {
          const port = await at.port("office");
          const [app] = (await port.rows("applications")).filter((a) => a["state"] === "sent");
          const conv = await askMore(port, app!, "Your application", "Which evenings suit you?", t);
          expect((await port.rows("conversation_messages")).some((m) => m["conversation_id"] === conv["id"] && m["from"] === "staff")).toBe(true);
          await decide(port, app!, "accepted");
          expect((await port.rows("applications")).find((a) => a["id"] === app!["id"])).toMatchObject({ state: "accepted" });
        });
        it("finance may not confirm a link, and reads only who is whose guardian", async () => {
          const port = await at.port("finance");
          const [link] = await (await at.port("owner")).rows("guardian_links");
          // To bill one of them (`roles.ts`): the two people and whether it stands, and no more of it.
          const seen = await port.rows("guardian_links");
          expect(seen.length).toBeGreaterThan(0);
          for (const row of seen) expect(Object.keys(row).filter((k) => row[k] !== undefined).sort()).toEqual(["guardian_id", "id", "state", "student_id"]);
          await expect(port.update("guardian_links", link!["id"], { state: "ended" })).rejects.toThrow();
        });
      });

      describe("O4 instructors", () => {
        it("the head sends Kofi's course back and approves it; the office may not", async () => {
          const head = await at.port("head");
          const kofi = (await head.rows("courses")).find((c) => c["owner"] === "instructor")!;
          // Kofi's edit sends it to review (D50); here the head stands in for that move.
          await head.update("courses", kofi["id"], { state: "review" });
          await review(head, kofi, false);
          expect((await head.rows("courses")).find((c) => c["id"] === kofi["id"])).toMatchObject({ state: "draft" });
          await head.update("courses", kofi["id"], { state: "review" });
          await review(head, kofi, true);
          expect((await head.rows("courses")).find((c) => c["id"] === kofi["id"])).toMatchObject({ state: "published" });
          await expect(review(await at.port("office"), kofi, false)).rejects.toThrow();
        });
        it("the office hands Marta's class to Tomás", async () => {
          const office = await at.port("office");
          const d = await loadInstructors(office);
          const id = (name: string) => String(d.staff.find((s) => s["name"] === name)!["id"]);
          await handOver(office, handOverPlan(d, id("Marta Ferreira"), id("Tomás Reis")), id("Tomás Reis"));
          const teen = (await office.rows("classes")).find((c) => c["name"] === "Teen B1")!;
          expect((await office.rows("class_staff")).find((r) => r["class_id"] === teen["id"])).toMatchObject({ staff_id: Number(id("Tomás Reis")) });
        });
        it("each person's second factor, yes or no, is Adminium's: kept on their staff row, read by the head, written by nobody (LA63)", async () => {
          const owner = await at.port("owner");
          const head = await at.port("head");
          const byName = async (name: string) => (await head.rows("staff")).find((s) => s["name"] === name)!;
          const yes = (row: Row) => row["has_second_factor"] === true || row["has_second_factor"] === 1;
          // Daniel signs in as the teacher, who set one up; a row naming nobody says no.
          expect(yes(await byName("Daniel Okafor"))).toBe(true);
          await owner.create("staff", { name: `Nobody ${engine}`, email: `nobody.${engine}@example.com`, kind: "teacher" });
          expect(yes(await byName(`Nobody ${engine}`))).toBe(false);
          // Someone new, with no second factor yet: no; once they set one up, yes, without anyone writing the row.
          const roles = ok(await at.owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
          const email = `factor.${engine}@tessera-staff.dev`;
          const invited = ok(await at.owner.post<{ invite: { token: string } }>("/api/v1/users", { email, name: `Factor ${engine}`, roleIds: [roles.find((r) => r.name === "Teacher")!.id] }), 201);
          const password = `${randomBytes(18).toString("base64url")}Aa1!`;
          ok(await new Caller(at.server.base, { origin: at.server.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
          const person = new Caller(at.server.base, { origin: at.server.base });
          await person.signInToScreens(email, password);
          const userId = ok(await person.get<{ user?: { id: string } }>("/apps/learning-platform/staff/surface-config.json")).user!.id;
          const row = await owner.create("staff", { name: `Factor ${engine}`, email, kind: "teacher", user_id: userId });
          expect(yes(await byName(`Factor ${engine}`))).toBe(false);
          await person.setUpSecondFactor(password);
          // Adminium tells the row once they have (LA68, 0.4.6). It does so after answering, so the row is read until it says so.
          await until(async () => (yes(await byName(`Factor ${engine}`)) ? true : undefined), "the staff row to say yes", 20_000, 250);
          expect(yes(await byName(`Factor ${engine}`))).toBe(true);
          // Nobody writes it, the owner included.
          await expect(owner.update("staff", row["id"], { has_second_factor: false })).rejects.toThrow();
          expect(yes(await byName(`Factor ${engine}`))).toBe(true);
        });
        it("only the owner adds a staff row (DT16-1)", async () => {
          const v = { name: "Ana Prates", email: "ana.prates@example.com", kind: "teacher" };
          await expect(inviteStaff(await at.port("head"), v, t)).rejects.toThrow();
          expect(await inviteStaff(await at.port("owner"), v, t)).toMatchObject({ name: "Ana Prates", kind: "teacher" });
        });
      });

      describe("O10 memberships, as finance", () => {
        it("saves a collection plan, takes a course off it, and moves a plan's price", async () => {
          const port = await at.port("finance");
          const d = await loadMemberships(port);
          const ids = d.courses.filter((c) => c["kind"] === "recorded").slice(0, 2).map((c) => String(c["id"]));
          const row = await savePlan(port, d, null, { name: "Starter", price: "9", covers: "collection", credits: "", description: "Two courses", courses: ids }, t);
          await savePlan(port, await loadMemberships(port), row, { name: "Starter", price: "9", covers: "collection", credits: "", description: "One course", courses: [ids[0]!] }, t);
          const after = await loadMemberships(port);
          expect(after.planCourses.filter((pc) => pc["plan_id"] === row["id"]).map((pc) => String(pc["course_id"]))).toEqual([ids[0]]);
          const library = after.plans.find((p) => p["name"] === "Library")!;
          // The sample's three Library members are Adminium's test memberships (LA28): each is moved or told as left.
          const moved = await movePrice(port, after, library, "21", t);
          expect(moved.moved + moved.left).toBe(3);
          expect(Number((await port.rows("membership_plans")).find((p) => p["id"] === library["id"])!["price"])).toBe(21);
        });
        it("a sample member is Adminium's own, with its desk's actions (LA28)", async () => {
          const port = await at.port("finance");
          const d = await loadMemberships(port);
          const member = d.members.find((m) => m["status"] === "active")!;
          const panel = await port.memberPanel(member["id"]);
          expect(panel).not.toBeNull();
          expect(panel!.actions.length).toBeGreaterThan(0);
        });
        it("Adminium's desk keeps no record of a row it never made", async () => {
          expect(await (await at.port("finance")).memberPanel(999999)).toBeNull();
        });
        it("the office may not edit a plan", async () => {
          const office = await at.port("office");
          const [plan] = await office.rows("membership_plans");
          await expect(office.update("membership_plans", plan!["id"], { price: 30 })).rejects.toThrow();
        });
      });

      describe("O1 programmes, as the office", () => {
        it("closing Teen B1 is refused by its drafts; closing Teen B2 writes each move and ends the class", async () => {
          const office = await at.port("office");
          const d = await loadProgrammes(office);
          const id = (name: string) => String(d.classes.find((c) => c["name"] === name)!["id"]);
          const b1 = closePlan(d, id("Teen B1"))!;
          expect(b1.drafts.length).toBeGreaterThan(0);
          await expect(closeYear(office, d, b1, {}, t)).rejects.toThrow("publish them first");
          const b2 = closePlan(d, id("Teen B2"))!;
          expect(b2.drafts).toEqual([]);
          expect(b2.next).toBeNull();
          const n = b2.students.length;
          expect(await closeYear(office, d, b2, Object.fromEntries(b2.students.map((m) => [String(m["person_id"]), "repeats"])), t)).toEqual({ promoted: 0, repeats: n, left: 0 });
          expect((await office.rows("year_moves")).filter((m) => m["school_year"] === "2026/27" && m["kind"] === "repeats")).toHaveLength(n);
          expect(closePlan(await loadProgrammes(office), id("Teen B2"))!.students).toEqual([]);
        });
        it("adds a draft programme; finance may not", async () => {
          expect(await newProgramme(await at.port("office"), { title: "Summer school", kind: "track", description: "" }, t)).toMatchObject({ state: "draft" });
          await expect(newProgramme(await at.port("finance"), { title: "X", kind: "track", description: "" }, t)).rejects.toThrow();
        });
      });

      describe("O2 terms and timetable, as the office", () => {
        it("pasted holidays keep their dates; a substitute and another room are written for a day the class meets", async () => {
          const office = await at.port("office");
          const d = await loadTimetable(office);
          const term = d.terms.find((x) => x["school_year"] === "2026/27" && x["name"] === "Term 1")!;
          // The contract's seed moves the sample's days to the real calendar: read them, don't assume them.
          const republic = String(d.breaks.find((x) => x["name"] === "Republic Day")!["from_on"]).slice(0, 10);
          const extra = String(term["ends_on"]).slice(0, 10);
          expect(await addHolidays(office, d, term, `${republic} Implantação da República\n${extra} Last day`, t)).toEqual({ added: 1, skipped: [] });
          const teenB1 = String(d.classes.find((c) => c["name"] === "Teen B1")!["id"]);
          const tomas = String(d.staff.find((s) => s["name"] === "Tomás Reis")!["id"]);
          const meets = (weekday: number) => {
            const at = new Date(`${String(term["starts_on"]).slice(0, 10)}T12:00:00Z`);
            at.setUTCDate(at.getUTCDate() + 14);
            while (at.getUTCDay() !== weekday) at.setUTCDate(at.getUTCDate() + 1);
            return at.toISOString().slice(0, 10);
          };
          const sub = await addChange(office, d, { classId: teenB1, on: meets(1), kind: "substitute", room: "", staffId: tomas, note: "" }, t);
          expect(String(sub["staff_id"])).toBe(tomas);
          await addChange(office, d, { classId: teenB1, on: meets(3), kind: "room", room: "Room 5", staffId: "", note: "" }, t);
          const after = await loadTimetable(office);
          expect(after.changes.filter((x) => String(x["class_id"]) === teenB1).map((x) => x["kind"])).toEqual(expect.arrayContaining(["substitute", "room"]));
          expect(after.breaks.some((x) => String(x["from_on"]).startsWith(extra))).toBe(true);
        });
        it("finance may not", async () => {
          const finance = await at.port("finance");
          const d = await loadTimetable(finance);
          const teenB1 = d.classes.find((c) => c["name"] === "Teen B1")!;
          const term = d.terms.find((x) => String(x["id"]) === String(teenB1["term_id"]))!;
          const at2 = new Date(`${String(term["starts_on"]).slice(0, 10)}T12:00:00Z`);
          at2.setUTCDate(at2.getUTCDate() + 14);
          while (at2.getUTCDay() !== 1) at2.setUTCDate(at2.getUTCDate() + 1);
          const tried = addChange(finance, d, { classId: String(teenB1["id"]), on: at2.toISOString().slice(0, 10), kind: "cancelled", room: "", staffId: "", note: "" }, t);
          // Refused by the engine, not by the screen's own checks.
          await expect(tried).rejects.toThrow();
          await expect(tried).rejects.not.toThrow(/meet|outside|Pick|Name the room/);
        });
      });

      describe("O7 report cards, as the office", () => {
        // First, while Teen B1 still has cards to draft.
        it("finance reads no report card, so drafts none (T19b A8)", async () => {
          const finance = await at.port("finance");
          await expect(loadCards(finance)).rejects.toThrow(/access/);
          const [teen] = (await finance.rows("classes")).filter((c) => c["name"] === "Teen B1");
          await expect(finance.create("report_cards", { class_id: teen!["id"], term_id: teen!["term_id"], title: "Teen B1", state: "draft" })).rejects.toThrow(/access|permission|allowed/i);
        });
        it("drafts Teen B1 from the gradebook, keeps a comment, publishes once TEEN B1 is typed", async () => {
          const office = await at.port("office");
          let d = await loadCards(office);
          const cls = d.classes.find((c) => c["name"] === "Teen B1")!;
          const leo = d.people.find((p) => p["name"] === "Leo Santos")!;
          const first = await draftFromGradebook(office, d, cls, t);
          expect(first.made + first.updated).toBeGreaterThan(1);
          d = await loadCards(office);
          const card = cardOf(d, cls, leo["id"])!;
          expect(linesOf(d, card).map((l) => [l["area"], Number(l["mark"])])).toEqual([
            ["Speaking 1", 15],
            ["Writing 1", 14],
            ["Test 1 (paper)", 16],
          ]);
          await saveComments(office, d, card, { comment: "A good start.", outcome: "", lines: { [String(linesOf(d, card)[0]!["id"])]: "Clear and confident." } });
          d = await loadCards(office);
          await expect(publish(office, d, cls, "TEEN B2", t)).rejects.toThrow("TEEN B1");
          const n = await publish(office, d, cls, "teen b1", t);
          expect(n).toBeGreaterThan(1);
          d = await loadCards(office);
          const after = cardOf(d, cls, leo["id"])!;
          expect(after["state"]).toBe("published");
          expect(after["published_at"]).toBeTruthy();
          expect(after["comment"]).toBe("A good start.");
          expect(linesOf(d, after)[0]!["comment"]).toBe("Clear and confident.");
        }, 120_000);
      });

      // ── T18 ────────────────────────────────────────────────────────────────────────────────────────────────────
      describe("E15 gradebook (T18)", () => {
        it("the teacher keeps their own courses' books: a paper mark, an item, the weights", async () => {
          const teacher = await at.port("teacher");
          expect(teacher.me().role).toBe("teacher");
          let d = await loadBook(teacher);
          const mine = coursesFor(d, teacher.me()).map((c) => c["title"]);
          expect(mine).toEqual(expect.arrayContaining(["B1 Evenings — Term 1", "Teen B1 — 2026/27"]));
          // Adminium gives a teacher their own courses' rows alone.
          expect(d.courses.some((c) => c["title"] === "Portuguese for Newcomers (A1)")).toBe(false);
          const teen = d.courses.find((c) => c["title"] === "Teen B1 — 2026/27")!;
          let book = bookOf(d, teen["id"])!;
          const test1 = book.items.find((i) => i["typed"] === true)!;
          const maya = book.students.find((p) => p["name"] === "Maya Costa")!;
          expect(book.markOf(test1["id"], maya["id"])).toBe(12);
          expect(await saveMarks(teacher, d, book, { [cellKey(test1["id"], maya["id"])]: "14.5" }, new Date().toISOString(), t)).toBe(1);
          d = await loadBook(teacher);
          book = bookOf(d, teen["id"])!;
          expect(book.markOf(test1["id"], maya["id"])).toBe(14.5);
          expect(d.grades.find((g) => g["grade_item_id"] === test1["id"] && g["person_id"] === maya["id"])).toMatchObject({ graded_by: teacher.me().id, released: true });
          expect(await addItem(teacher, d, teen["id"], { title: `Dictation ${engine}`, categoryId: String(book.categories[1]!["id"]), outOf: "20" }, t)).toMatchObject({ typed: true, out_of: 20 });
          const b1 = d.courses.find((c) => c["title"] === "B1 Evenings — Term 1")!;
          const rows = bookOf(d, b1["id"])!.categories.map((c) => ({ id: String(c["id"]), name: String(c["name"]), weight: String(c["weight"]) }));
          await saveWeights(teacher, d, b1["id"], [{ ...rows[0]!, weight: "25" }, rows[1]!, { ...rows[2]!, weight: "45" }], t);
          d = await loadBook(teacher);
          expect(bookOf(d, b1["id"])!.categories.map((c) => [c["name"], Number(c["weight"])])).toEqual([["Homework", 25], ["Quizzes", 30], ["Final", 45]]);
        });
        it("the office may not add an item; the instructor reads no gradebook", async () => {
          const office = await at.port("office");
          const d = await loadBook(office);
          const teen = d.courses.find((c) => c["title"] === "Teen B1 — 2026/27")!;
          await expect(addItem(office, d, teen["id"], { title: "Not mine", categoryId: null, outOf: "20" }, t)).rejects.toThrow();
          await expect(loadBook(await at.port("instructor"))).rejects.toThrow();
        });
      });
      describe("peer review (T18)", () => {
        it("the teacher sets the window, and late work joins the plan: never one's own, every piece reviewed", async () => {
          const owner = await at.port("owner");
          const all = await loadPeer(owner);
          const unit3 = all.assignments.find((a) => a["title"] === "Unit 3 opinion paragraph")!;
          const mei = all.people.find((p) => p["name"] === "Mei Lin")!;
          // A new hand-in starts as a draft (the table's rule), then is handed in.
          const draft = await owner.create("submissions", { assignment_id: unit3["id"], course_id: unit3["course_id"], person_id: mei["id"], state: "draft", body: `Mei's paragraph ${engine}` });
          await owner.update("submissions", draft["id"], { state: "handed_in" });

          const teacher = await at.port("teacher");
          let d = await loadPeer(teacher);
          const a = d.assignments.find((x) => x["id"] === unit3["id"])!;
          const ends = wallIn(new Date(Date.now() + 7 * 86_400_000).toISOString(), teacher.zone());
          await savePeerSettings(teacher, d, a, { count: "2", endsAt: ends, rubricId: String(a["rubric_id"]), lateAllowed: true }, t);
          d = await loadPeer(teacher);
          const now = new Date().toISOString();
          expect(peerOf(d, a["id"], now)!.short).toBe(3);
          const added = await assignReviewers(teacher, d, a["id"], now, t);
          expect(added).toBeGreaterThan(0);
          d = await loadPeer(teacher);
          const p = peerOf(d, a["id"], now)!;
          expect(p.short).toBe(0);
          for (const x of d.tasks.filter((x) => String(x["assignment_id"]) === String(a["id"]))) {
            const sub = d.submissions.find((s) => String(s["id"]) === String(x["submission_id"]))!;
            expect(String(sub["person_id"])).not.toBe(String(x["reviewer_id"]));
          }
          expect(await assignReviewers(teacher, d, a["id"], now, t)).toBe(0);
        });
      });
      describe("recordings (T18)", () => {
        it("the teacher adds a past recorded session's link, kept the school's days, and removes it now", async () => {
          const teacher = await at.port("teacher");
          let d = await loadRecordings(teacher);
          const b1 = d.classes.find((c) => String(c["name"]).startsWith("B1 Evenings"))!;
          const now = new Date().toISOString();
          const s6 = d.sessions.find((x) => String(x["class_id"]) === String(b1["id"]) && Number(x["n"]) === 6)!;
          const row = await addRecording(teacher, d, s6["id"], `https://meet.example.com/recordings/${engine}-6`, now, t);
          expect(row).toMatchObject({ kind: "link" });
          d = await loadRecordings(teacher);
          const line = recordingsOf(d, b1["id"], teacher.today()).find((l) => String(l.row["id"]) === String(row["id"]))!;
          expect(line.left).toBeLessThanOrEqual(90);
          expect(line.left).toBeGreaterThan(60);
          await expect(addRecording(teacher, d, s6["id"], "https://meet.example.com/again", now, t)).rejects.toThrow("already has");
          await teacher.remove("recordings", row["id"]);
          expect((await loadRecordings(teacher)).recordings.some((r) => String(r["id"]) === String(row["id"]))).toBe(false);
        });
      });
      describe("bundles (T18)", () => {
        // The office has read so much in this file that Adminium asks it to wait out the minute, and the screen's port waits
        // and reads again: the bundle itself takes a second.
        it("the head makes a bundle, cuts its price with D59's lowest, ends it; the office may not", { timeout: 120_000 }, async () => {
          const head = await at.port("head");
          let d = await loadProgrammes(head);
          const ids = ["Business English Emails", "Portuguese for Newcomers (A1)"].map((x) => String(d.courses.find((c) => c["title"] === x)!["id"]));
          const at0 = new Date().toISOString();
          const row = await saveBundle(head, d, null, { title: `Start in Lisbon ${engine}`, courseIds: ids, price: "129" }, at0, t);
          expect(row).toMatchObject({ bundle: true, state: "draft" });
          d = await loadProgrammes(head);
          expect(coursesOf(d, row["id"]).sort()).toEqual([...ids].sort());
          const offer = d.offers.find((o) => String(o["id"]) === String(row["id"]))!;
          const cut = await saveBundle(head, d, offer, { title: `Start in Lisbon ${engine}`, courseIds: ids, price: "119" }, new Date().toISOString(), t);
          expect(Number(cut["price"])).toBe(119);
          expect(Number(cut["lowest_30d"])).toBe(129);
          const office = await at.port("office");
          const od = await loadProgrammes(office);
          await expect(saveBundle(office, od, od.offers.find((o) => String(o["id"]) === String(row["id"]))!, { title: "Not mine", courseIds: ids, price: "100" }, new Date().toISOString(), t)).rejects.toThrow();
          // A draft never sold cannot end (`states.ts`): it is deleted with its links.
          expect(await endBundle(head, cut, (await loadProgrammes(head)).offerCourses)).toBeNull();
          expect((await loadProgrammes(head)).offers.some((o) => String(o["id"]) === String(row["id"]))).toBe(false);
          // Work English, on sale, ends and stays.
          const work = (await loadProgrammes(head)).offers.find((o) => o["title"] === "Work English" && o["seats"] !== true)!;
          expect((await endBundle(head, work))!["state"]).toBe("ended");
        });
      });
      describe("course export and import (T18)", () => {
        it("the head exports Business English Emails and imports it back as a new draft; the office may not", async () => {
          const head = await at.port("head");
          const course = (await head.rows("courses")).find((c) => c["title"] === "Business English Emails")!;
          const src = await loadCourseSource(head, course["id"]);
          const plan = planImport(exportZip(src, new Date().toISOString()));
          if (typeof plan === "string") throw new Error(plan);
          const made = await writeImport(head, plan, ` (imported ${engine})`);
          expect(made["state"]).toBe("draft");
          const copy = await loadCourseSource(head, made["id"]);
          expect(copy.lessons.map((l) => String(l["title"])).sort()).toEqual(src.lessons.map((l) => String(l["title"])).sort());
          expect(copy.modules).toHaveLength(src.modules.length);
          expect(copy.assignments).toHaveLength(src.assignments.length);
          expect(copy.prerequisites).toHaveLength(src.prerequisites.length);
          await expect(writeImport(await at.port("office"), plan, " (office)")).rejects.toThrow();
        });
      });
      describe("affiliates (T18)", () => {
        it("finance pauses and resumes Ella, sets her a rate, and sees no buyer; a teacher may not", async () => {
          const finance = await at.port("finance");
          let d = await loadAffiliates(finance);
          const ella = affiliateLines(d).find((l) => l.name === "Ella Fischer")!;
          expect(ella).toMatchObject({ state: "active", bought: 1, refused: 1 });
          expect(ella.code).toMatch(/^AF-/);
          expect((await moveAffiliate(finance, ella.row, "pause", t))["state"]).toBe("paused");
          d = await loadAffiliates(finance);
          const paused = d.affiliates.find((a) => String(a["id"]) === String(ella.row["id"]))!;
          expect((await moveAffiliate(finance, paused, "resume", t))["state"]).toBe("active");
          expect(Number((await setRate(finance, paused, "15", t))["rate"])).toBe(15);
          await setRate(finance, paused, "20", t);
          const teacher = await at.port("teacher");
          await expect(moveAffiliate(teacher, paused, "pause", t)).rejects.toThrow();
        });
      });
      describe("E14 certificates (T18)", () => {
        it("the teacher revokes their own course's certificate with a reason, sets its expiry, and touches no other", async () => {
          const owner = await at.port("owner");
          const all = await loadCertificates(owner);
          const teen = all.courses.find((c) => c["title"] === "Teen B1 — 2026/27")!;
          const maya = all.people.find((p) => p["name"] === "Maya Costa")!;
          const made = await owner.create("certificates", { person_id: maya["id"], course_id: teen["id"], title: String(teen["title"]), issued_on: "2026-10-13", expires_on: "2028-10-13" });
          expect(String(made["code"]).slice(0, 4)).toBe("CRT-");
          const aylins = all.certificates.find((c) => c["course_id"] !== null)!;

          const teacher = await at.port("teacher");
          const d = await loadCertificates(teacher);
          // Adminium gives a teacher their own courses' certificates alone.
          expect(d.certificates.map((c) => String(c["id"]))).toEqual([String(made["id"])]);
          const mine = issuedFor(d, teacher.me(), ALL_COURSES, "2026-10-13");
          expect(mine.map((i) => [i.student, i.state])).toEqual([["Maya Costa", "valid"]]);
          await revoke(teacher, mine[0]!.row, `Issued by mistake ${engine}`, new Date().toISOString(), t);
          const after = (await loadCertificates(teacher)).certificates[0]!;
          expect(after).toMatchObject({ revoked_reason: `Issued by mistake ${engine}` });
          expect(after["revoked_at"]).not.toBeNull();
          await expect(revoke(teacher, aylins, "Not mine", new Date().toISOString(), t)).rejects.toThrow();
          // A teacher writes only the revoke on a certificate: its dates stay the school's.
          await expect(teacher.update("certificates", made["id"], { expires_on: "2030-01-01" })).rejects.toThrow();
          await saveCourseCertificate(teacher, d.courses.find((c) => c["id"] === teen["id"])!, { certificate_months: 24, certificate_needs_check: true });
          expect((await loadCertificates(teacher)).courses.find((c) => c["id"] === teen["id"])).toMatchObject({ certificate_months: 24, certificate_needs_check: true });
        });
      });
    });
  });
});
