/**
 * O1 Programmes on the sample: the track and the school years as the comp draws them, the bundle, a new programme,
 * and closing a year — refused while report cards are drafts, then each student's move.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Programmes, { closePlan, closeYear, loadProgrammes, newProgramme, studentsOf, teachersOf } from "./Programmes.tsx";

const t = translator("en-US");

describe("O1's reading", () => {
  it("names a course's teachers, not its assistants", async () => {
    const d = await loadProgrammes(sampleStaff("rui"));
    expect(teachersOf(d, 7)).toEqual(["Daniel Okafor", "Sofia Brandão"]);
  });
  it("plans Teen B1's close: Teen B2 next, refused by its drafts", async () => {
    const d = await loadProgrammes(sampleStaff("rui"));
    const plan = closePlan(d, "2")!;
    expect(plan.year["name"]).toBe("Teen B1");
    expect(plan.next!["name"]).toBe("Teen B2");
    expect(plan.drafts.length).toBeGreaterThan(0);
    expect(plan.students.length).toBe(studentsOf(d, 2).length);
  });
});

describe("O1's writes, as the office", () => {
  it("closing refuses while report cards are drafts; then writes a move per student", async () => {
    const port = sampleStaff("rui");
    const d = await loadProgrammes(port);
    const plan = closePlan(d, "2")!;
    await expect(closeYear(port, d, plan, {}, t)).rejects.toThrow("publish them first");
    const published = { ...plan, drafts: [] };
    const first = String(plan.students[0]!["person_id"]);
    const c = await closeYear(port, d, published, { [first]: "repeats" }, t);
    expect(c).toEqual({ promoted: plan.students.length - 1, repeats: 1, left: 0 });
    const moves = (await port.rows("year_moves")).filter((m) => m["school_year"] === "2026/27");
    expect(moves).toHaveLength(plan.students.length);
    expect(moves.find((m) => String(m["person_id"]) === first)).toMatchObject({ kind: "repeats", to_year_id: plan.year["id"], decided_by: "rui" });
    expect(studentsOf(await loadProgrammes(port), 2)).toHaveLength(0);
  });
  it("adds a programme as a draft; finance may not", async () => {
    expect(await newProgramme(sampleStaff("rui"), { title: "Summer school", kind: "track", description: "" }, t)).toMatchObject({ title: "Summer school", state: "draft" });
    await expect(newProgramme(sampleStaff("beatriz"), { title: "X", kind: "track", description: "" }, t)).rejects.toThrow();
  });
});

describe("O1 board", () => {
  it("draws the comp", async () => {
    const port = sampleStaff("rui");
    staff.set({ port, school: "Tessera Languages" });
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Programmes port={port} preload={await loadProgrammes(port)} />
      </I18nProvider>,
    );
    for (const s of ["2026/27", "New programme", "B1 Evenings", "Track · 1 term", "Term 1", "Mon 14 Sep – Fri 18 Dec", "B1 Evenings — Term 1", "Daniel Okafor, Sofia Brandão", "€420.00"]) expect(out).toContain(s);
    for (const s of ["Teen Programme", "School years", "Teen A2", "Everyday English, first exams", "Teen B1 — 2026/27 · Marta Ferreira · ", "€360.00", "Close the year…"]) expect(out).toContain(s);
    for (const s of ["Bundles", "Work English", "Business English Emails + Meetings in English", "€99.00"]) expect(out).toContain(s);
    expect(out.match(/Work English/g)).toHaveLength(1);
  });
});
