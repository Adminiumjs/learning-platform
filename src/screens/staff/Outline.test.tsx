/**
 * E3 Course outline on the sample: B1 Evenings' modules and their release for its class (Unit 5 on Thu 15 Oct at
 * 19:00, the later of its release and its own date), moving, a module added, a release set, the drip, prerequisites
 * refused in a loop, the live parts; the screen's words.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { liveParts, moduleRelease, moveWrites, nextOpening, outlineOf, prerequisiteProblem, releaseMode } from "../../lib/outline.ts";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import Outline, { addLesson, addModule, addPrerequisite, loadOutline, move, openAll, reorder, setDrip, setRelease } from "./Outline.tsx";

const t = translator("en-US");
const NOW = "2026-10-13T08:20:00.000Z";
const ZONE = "Europe/Lisbon";

async function b1(persona: "daniel" | "head" = "daniel") {
  const port = sampleStaff(persona);
  const courses = await port.rows("courses");
  const id = courses.find((c) => c["title"] === "B1 Evenings — Term 1")!["id"];
  return { port, id, d: await loadOutline(port, id) };
}

describe("E3's rule", () => {
  it("B1 Evenings: ten units in order, Unit 5 opens for the class on Thu 15 Oct at 19:00", async () => {
    const { d } = await b1();
    const o = outlineOf(d);
    expect(o.map((m) => m.module?.["title"]).slice(2, 5)).toEqual(["Unit 3 · Opinions", "Unit 4 · Polite requests and complaints", "Unit 5 · Meetings"]);
    const classId = String(d.classes[0]!["id"]);
    expect(moduleRelease(d, o[3]!.lessons, classId, NOW)).toEqual({ kind: "open" });
    expect(moduleRelease(d, o[4]!.lessons, classId, NOW)).toEqual({ kind: "opens", at: "2026-10-15T18:00:00.000Z" });
    expect(nextOpening(d, classId, NOW)).toEqual({ module: "Unit 5", at: "2026-10-15T18:00:00.000Z" });
    expect(releaseMode(d, NOW)).toBe("class");
    expect(liveParts(d, classId, ZONE)).toEqual({ from: 1, to: 26, days: ["Tue", "Thu"], start: "19:00", end: "20:30" });
  });
  it("a lesson with no release for the class never opens to it; a move swaps two positions", () => {
    const d = { course: {}, modules: [], lessons: [], prerequisites: [], classes: [], releases: [], sessions: [], assignments: [] };
    expect(moduleRelease(d, [{ id: 1 }], "1", NOW)).toEqual({ kind: "none" });
    expect(moveWrites([{ id: 1, position: 1 }, { id: 2, position: 2 }], 2, -1)).toEqual([{ id: 2, position: 1 }, { id: 1, position: 2 }]);
    expect(moveWrites([{ id: 1, position: 1 }, { id: 2, position: 2 }], 1, -1)).toEqual([]);
    expect(moveWrites([{ id: 1, position: 3 }, { id: 2, position: 3 }], 2, -1)).toEqual([{ id: 1, position: 2 }, { id: 2, position: 1 }]);
  });
  it("a prerequisite may not need itself, repeat, or loop", async () => {
    const { d } = await b1();
    const [complaints, polite] = [d.lessons.find((l) => l["title"] === "Complaints")!, d.lessons.find((l) => l["title"] === "Making polite requests")!];
    expect(prerequisiteProblem(d, complaints["id"], complaints["id"])).toBe("self");
    expect(prerequisiteProblem(d, complaints["id"], polite["id"])).toBe("twice");
    expect(prerequisiteProblem(d, polite["id"], complaints["id"])).toBe("loop");
  });
});

describe("E3's writes, as Daniel", () => {
  it("adds a module and a lesson in it, moves a module, drops a lesson elsewhere", async () => {
    const { port, id, d } = await b1();
    const m = await addModule(port, d, "Unit 11 · Presentations");
    expect(m).toMatchObject({ title: "Unit 11 · Presentations", position: 11 });
    let now = await loadOutline(port, id);
    const l = await addLesson(port, now, m["id"], "Openings");
    expect(l).toMatchObject({ module_id: m["id"], kind: "text" });
    now = await loadOutline(port, id);
    await move(port, "modules", now.modules, m["id"], -1);
    now = await loadOutline(port, id);
    expect(outlineOf(now).map((x) => x.module?.["title"]).slice(-2)).toEqual(["Unit 11 · Presentations", "Unit 10"]);
    const unit4 = outlineOf(now)[3]!.lessons;
    await reorder(port, "lessons", unit4, unit4[2]!["id"], unit4[0]!["id"]);
    expect(outlineOf(await loadOutline(port, id))[3]!.lessons.map((x) => x["title"])).toEqual(["Complaints", "Polite requests", "Making polite requests"]);
  });
  it("sets Unit 5 for the class a day earlier; its lessons' own date still holds", async () => {
    const { port, id, d } = await b1();
    const classId = String(d.classes[0]!["id"]);
    const unit5 = outlineOf(d)[4]!.lessons;
    await setRelease(port, d, unit5, classId, "2026-10-14T18:00:00.000Z");
    const after = await loadOutline(port, id);
    expect(after.releases.filter((r) => unit5.some((l) => l["id"] === r["lesson_id"])).map((r) => r["opens_at"])).toEqual(["2026-10-14T18:00:00.000Z", "2026-10-14T18:00:00.000Z"]);
    expect(moduleRelease(after, unit5, classId, NOW)).toEqual({ kind: "opens", at: "2026-10-15T18:00:00.000Z" });
  });
  it("the drip on and off; all at once releases every lesson now", async () => {
    const { port, id, d } = await b1();
    await setDrip(port, d.course, 7);
    expect(releaseMode(await loadOutline(port, id), NOW)).toBe("drip");
    const after = await loadOutline(port, id);
    await openAll(port, after, String(after.classes[0]!["id"]), NOW);
    const done = await loadOutline(port, id);
    expect(done.course["drip_days"]).toBeNull();
    expect(done.releases.every((r) => r["opens_at"] === NOW)).toBe(true);
  });
  it("adds a prerequisite; a loop is refused in the school's words", async () => {
    const { port, d } = await b1();
    const [opinions, agendas] = [d.lessons.find((l) => l["title"] === "Opinions")!, d.lessons.find((l) => l["title"] === "Agendas")];
    const target = agendas ?? d.lessons.find((l) => l["title"] === "Lesson 12")!;
    expect(await addPrerequisite(port, d, target["id"], opinions["id"], t)).toMatchObject({ needs_lesson_id: opinions["id"] });
    const polite = d.lessons.find((l) => l["title"] === "Making polite requests")!;
    const complaints = d.lessons.find((l) => l["title"] === "Complaints")!;
    await expect(addPrerequisite(port, d, polite["id"], complaints["id"], t)).rejects.toThrow("neither could open");
  });
  it("an assistant may read the outline and change none of it", async () => {
    const port = sampleStaff("leonor");
    const { id, d } = await b1();
    const mine = await loadOutline(port, id);
    expect(mine.lessons.length).toBe(d.lessons.length);
    await expect(addModule(port, mine, "Mine")).rejects.toThrow();
  });
});

describe("E3's screen", () => {
  it("draws the comp's parts for B1 Evenings", async () => {
    const { port, d } = await b1();
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Outline port={port} preload={d} courseId={String(d.course["id"])} now={NOW} />
      </I18nProvider>,
    );
    for (const w of ["Course outline", "Outline · B1 Evenings — Term 1", "Add a module", "Unit 3 · Opinions", "Open", "B1 Evenings: opens Thu 15 Oct, 19:00", "Drag to reorder, or use the menu", "Release", "Per class, on a date", "B1 Evenings: Unit 5 opens Thu 15 Oct, 19:00", "Drip from enrolment", "All at once", "Prerequisites", "“Complaints” needs “Making polite requests” done.", "Live parts", "Sessions 1–26 · Tue and Thu,", "19:00–20:30"]) expect(out, w).toContain(w);
  });
});
