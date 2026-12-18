/**
 * E6 Classes (with E11 Students and E12 Student record inside) on the sample: Daniel's B1 Evenings, its line, roster,
 * extension request and study room; the office's German A2 waiting list and a move; each write as the role that makes
 * it, each refusal as the role that may not (D43: a place and an offer are the office's).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import Classes, { daysWords, loadAll, decideExtension, extensionsOf, factsOf, loadClasses, mayPlace, moveStudent, moveTargets, offerPlace, parseExtra, setExtraTime, waitingOf, type ClassesData } from "./Classes.tsx";
import { attendanceOf, BEHIND_AT, gradesLine, heldWords, lateWork, loadPeople, maskEmail, Record, recordCourses, studentLines } from "./People.tsx";
import { myClasses, nowOf } from "./teach.ts";

const t = translator("en-US");
const TODAY = "2026-10-13";
const classOf = (d: ClassesData, name: string) => d.classes.find((c) => c["name"] === name)!;
const personOf = (d: { people: Record<string, unknown>[] }, name: string) => d.people.find((p) => p["name"] === name)!;
const draw = async (persona: Persona, props: Record<string, unknown> = {}) => {
  const port = sampleStaff(persona);
  const preload = await loadAll(port);
  return renderToStaticMarkup(
    <I18nProvider>
      <Classes port={port} preload={preload} {...props} />
    </I18nProvider>,
  );
};

describe("E6's reading", () => {
  it("Daniel's classes are his own: B1 Evenings, with its days, dates, teachers and link", async () => {
    const port = sampleStaff("daniel");
    const d = await loadClasses(port);
    expect(myClasses(d, port.me()).map((c) => c["name"])).toEqual(["B1 Evenings"]);
    const f = factsOf(d, classOf(d, "B1 Evenings")["id"], TODAY)!;
    expect(f.label).toBe("B1 Evenings — Term 1");
    expect(f.students).toHaveLength(14);
    expect(daysWords(f.days, t)).toBe("Tue and Thu");
    expect(f.hours).toBe("19:00–20:30");
    expect([f.first?.slice(0, 10), f.last?.slice(0, 10)]).toEqual(["2026-09-15", "2026-12-17"]);
    expect(f.teachers).toEqual(["Daniel Okafor", "Sofia Brandão"]);
    expect(f.assistants).toEqual(["Leonor Dias"]);
    expect([f.room, f.link]).toEqual([null, "https://meet.example.com/tessera-b1"]);
    const ext = extensionsOf(d, f);
    expect(ext.granted.map((e) => personOf(d, "Joana Pires")["id"] === e["person_id"])).toEqual([true]);
    expect(ext.asked.map((e) => d.people.find((p) => p["id"] === e["person_id"])!["name"])).toEqual(["Chiara Bianchi"]);
  });
  it("Marta's Teen B1 meets Mon, Wed and Fri in Room 2; Leo has +25%", async () => {
    const port = sampleStaff("marta");
    const d = await loadClasses(port);
    const f = factsOf(d, myClasses(d, port.me())[0]!["id"], TODAY)!;
    expect([f.label, daysWords(f.days, t), f.hours, f.room]).toEqual(["Teen B1 — 2026/27", "Mon, Wed and Fri", "16:30–18:00", "Room 2"]);
    const leo = d.members.find((m) => m["class_id"] === f.cls["id"] && m["person_id"] === personOf(d, "Leo Santos")["id"])!;
    expect(leo["extra_time"]).toBe(25);
  });
  it("the office sees German A2's waiting list in order, the class full at 12 of 12", async () => {
    const port = sampleStaff("rui");
    const d = await loadClasses(port);
    const f = factsOf(d, classOf(d, "German A2 Intensive")["id"], TODAY)!;
    expect([f.students.length, f.places]).toEqual([12, 12]);
    expect(waitingOf(d, f).map((w) => d.people.find((p) => p["id"] === w["person_id"])!["name"])).toEqual(["Nadia Petrova", "Sven Larsson", "Elif Kaya"]);
    expect(mayPlace(port.me())).toBe(true);
    expect(mayPlace(sampleStaff("daniel").me())).toBe(false);
  });
  it("draws the comp's parts for Daniel: no Move, the office's line, the request, the room", async () => {
    const out = await draw("daniel");
    expect(out).toContain("B1 Evenings — Term 1");
    expect(out).toContain("14 students");
    expect(out).toContain("Tue and Thu");
    expect(out).toContain("Extension to Sun 18 Oct");
    expect(out).toContain("Chiara Bianchi");
    expect(out).toContain("B1 Evenings — Room A");
    expect(out).toContain("The office moves students between classes.");
    expect(out).not.toContain(">Move…<");
  });
  it("draws Move… for the office", async () => {
    expect(await draw("rui")).toContain("Move…");
  });
});

describe("E6's writes, each as the role that makes it", () => {
  it("the teacher grants an extension; a decided one is refused again", async () => {
    const port = sampleStaff("daniel");
    const d = await loadClasses(port);
    const f = factsOf(d, classOf(d, "B1 Evenings")["id"], TODAY)!;
    const asked = extensionsOf(d, f).asked[0]!;
    expect(await decideExtension(port, asked, true, t)).toMatchObject({ state: "granted", decided_by: "daniel" });
    await expect(decideExtension(port, { ...asked, state: "granted" }, false, t)).rejects.toThrow("already decided");
  });
  it("the teacher sets and clears extra time; a bad percent is refused", async () => {
    const port = sampleStaff("daniel");
    const d = await loadClasses(port);
    const b1 = classOf(d, "B1 Evenings");
    const mei = personOf(d, "Mei Lin");
    expect(parseExtra("25%")).toEqual({ ok: true, value: 25 });
    expect(parseExtra("0")).toEqual({ ok: true, value: null });
    expect(parseExtra("250")).toEqual({ ok: false });
    expect(parseExtra("1.5")).toEqual({ ok: false });
    expect(await setExtraTime(port, d, b1["id"], mei["id"], "50", t)).toMatchObject({ extra_time: 50 });
    await expect(setExtraTime(port, d, b1["id"], mei["id"], "x", t)).rejects.toThrow("1 to 200");
    expect(await setExtraTime(port, d, b1["id"], mei["id"], "", t)).toMatchObject({ extra_time: null });
  });
  it("the office offers the first place, for 48 hours", async () => {
    const port = sampleStaff("rui");
    const d = await loadClasses(port);
    const f = factsOf(d, classOf(d, "German A2 Intensive")["id"], TODAY)!;
    const first = waitingOf(d, f)[0]!;
    const now = nowOf(port);
    expect(now).toBe("2026-10-13T08:20:00.000Z");
    expect(await offerPlace(port, first, now, t)).toMatchObject({ state: "offered", offered_at: now, offer_ends_at: "2026-10-15T08:20:00.000Z" });
    await expect(offerPlace(port, { ...first, state: "offered" }, now, t)).rejects.toThrow("already offered");
  });
  it("a teacher may not offer a place or move a student (D43)", async () => {
    const port = sampleStaff("daniel");
    const d = await loadClasses(port);
    const f = factsOf(d, classOf(d, "B1 Evenings")["id"], TODAY)!;
    await expect(offerPlace(port, { id: 1, state: "waiting" }, nowOf(port), t)).rejects.toThrow("Only the office and the head");
    await expect(moveStudent(port, d, f.students[0]!["id"], f.cls["id"], f.cls["id"], TODAY, t)).rejects.toThrow("Only the office and the head");
    // The sample port refuses a write the role isn't granted, as Adminium does.
    await expect(port.update("waiting_list", 1, { state: "offered" })).rejects.toThrow("may not update waiting_list");
  });
  it("the office moves Lucas to B1's Saturday group: his old place ends today, the new one starts, his enrolment follows", async () => {
    const port = sampleStaff("rui");
    const b1 = (await loadClasses(port)).classes.find((c) => c["name"] === "B1 Evenings")!;
    // The office opens a second group of the course first (the sample keeps one class a course).
    const saturday = await port.create("classes", { name: "B1 Evenings — Saturday group", course_id: b1["course_id"], term_id: b1["term_id"], state: "planned" });
    const d = await loadClasses(port);
    const f = factsOf(d, b1["id"], TODAY)!;
    expect(moveTargets(d, f).map((c) => c["name"])).toEqual(["B1 Evenings — Saturday group"]);
    const lucas = personOf(d, "Lucas Ferreira");
    await moveStudent(port, d, lucas["id"], b1["id"], saturday["id"], TODAY, t);
    const after = await loadClasses(port);
    expect(factsOf(after, b1["id"], TODAY)!.students.map((p) => p["name"])).not.toContain("Lucas Ferreira");
    expect(factsOf(after, saturday["id"], TODAY)!.students.map((p) => p["name"])).toEqual(["Lucas Ferreira"]);
    expect(after.members.find((m) => m["class_id"] === b1["id"] && m["person_id"] === lucas["id"])!["left_on"]).toBe(TODAY);
    const enrolment = (await port.rows("enrolments")).find((e) => e["person_id"] === lucas["id"] && e["course_id"] === b1["course_id"]);
    if (enrolment?.["class_id"] !== null && enrolment?.["class_id"] !== undefined) expect(enrolment["class_id"]).toBe(saturday["id"]);
    // Another course's class is no place to move to.
    const teen = after.classes.find((c) => c["name"] === "Teen B1")!;
    await expect(moveStudent(port, after, personOf(after, "Mei Lin")["id"], b1["id"], teen["id"], TODAY, t)).rejects.toThrow("same course");
  });
});

describe("E11 Students and E12 Student record", () => {
  it("B1 Evenings by name, progress from the enrolment, late work counted with extensions, never a rank", async () => {
    const port = sampleStaff("daniel");
    const d = await loadPeople(port);
    const b1 = d.classes.find((c) => c["name"] === "B1 Evenings")!;
    const lines = studentLines(d, b1["id"], TODAY, nowOf(port));
    const names = lines.map((l) => String(l.person["name"]));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(lines).toHaveLength(14);
    expect(lines.every((l) => l.behind === l.late >= BEHIND_AT)).toBe(true);
    // The sample keeps the Unit 3 paragraph (due Thu 8 Oct) handed in by Elif and Tiago alone, so it is late for the
    // others; the complaint e-mail (Thu 15 Oct) isn't late on Tuesday, and is on Friday.
    const aylin = personOf(d, "Aylin Demir");
    expect(lateWork(d, b1["course_id"], aylin["id"], nowOf(port)).map((a) => a["title"])).toEqual(["Unit 3 opinion paragraph"]);
    expect(lateWork(d, b1["course_id"], personOf(d, "Elif Kaya")["id"], nowOf(port))).toEqual([]);
    expect(lateWork(d, b1["course_id"], aylin["id"], "2026-10-16T09:00:00.000Z").map((a) => a["title"])).toEqual(["A complaint e-mail", "Unit 3 opinion paragraph"]);
    // Joana's extension to Sun 18 Oct keeps it from being late on Friday.
    expect(lateWork(d, b1["course_id"], personOf(d, "Joana Pires")["id"], "2026-10-16T09:00:00.000Z").map((a) => a["title"])).not.toContain("A complaint e-mail");
  });
  it("Aylin's record: how each enrolment is held, her grades by category, attendance; purchases locked for Daniel", async () => {
    const port = sampleStaff("daniel");
    const d = await loadPeople(port);
    const aylin = personOf(d, "Aylin Demir");
    const b1 = d.courses.find((c) => c["title"] === "B1 Evenings — Term 1")!;
    const e = d.enrolments.find((x) => x["person_id"] === aylin["id"] && x["course_id"] === b1["id"])!;
    expect(heldWords(d, e, t)).toMatch(/^Paying in parts|^In a programme|^Bought|^Enrolled by the office/);
    expect(gradesLine(d, b1["id"], aylin["id"])).toEqual([
      { category: "Homework", marks: [78, 85, 82] },
      { category: "Quizzes", marks: [80, 72, 88] },
    ]);
    const att = attendanceOf(d, aylin["id"], recordCourses(d, port.me()));
    expect(att.of).toBeGreaterThan(0);
    expect(d.purchases).toEqual([]);
    expect(maskEmail("aylin.demir@example.com")).toBe("a…@example.com");
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Record port={port} d={d} person={aylin} />
      </I18nProvider>,
    );
    expect(out).toContain("Enrolments and how each is held");
    expect(out).toContain("Shown to the office, finance and the head.");
    expect(out).toContain("None: Aylin is an adult.");
    expect(out).toContain("a…@example.com");
    expect(out).not.toContain("aylin.demir@example.com");
  });
  it("Leo for Marta: Carla, active, confirmed by the office; the year move; finance sees purchases", async () => {
    const d = await loadPeople(sampleStaff("marta"));
    const leo = personOf(d, "Leo Santos");
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Record port={sampleStaff("marta")} d={d} person={leo} />
      </I18nProvider>,
    );
    expect(out).toContain("Carla Santos");
    expect(out).toContain("confirmed by the office");
    expect(out).toContain("Year moves");
    expect(out).toMatch(/2025\/26.*Teen A2 → Promoted to.*Teen B1/);
    const money = await loadPeople(sampleStaff("beatriz"));
    expect(money.purchases.length).toBeGreaterThan(0);
  });
  it("draws the Students tab for Daniel", async () => {
    const out = await draw("daniel", { tab: "students" });
    expect(out).toContain("Listed by name. &quot;Falling behind&quot; = 3 or more items late. Never a ranking.");
    expect(out).toContain("Aylin Demir");
  });
});
