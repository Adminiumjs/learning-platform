/**
 * E1 Today on the sample, as each of the comps' people: Daniel's nine things (four rows), B1 Evenings' week with today's
 * live panel, Unit 5 opening on Thursday; Leonor's cut (no reports, no extensions, her teachers named); Kofi's course,
 * with no names (he reads none, D50); the head's every class.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import { scopesFor, todayFor, type Scope } from "../../lib/today.ts";
import { nowOf } from "../../staff/clock.ts";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import Today, { loadToday } from "./Today.tsx";

const ZONE = "Europe/Lisbon";
const NOW = "2026-10-13T08:20:00.000Z";
const ALL: Scope = { kind: "all" };

async function as(persona: Persona) {
  const port = sampleStaff(persona);
  const d = await loadToday(port);
  const me = port.me();
  return { port, d, who: { id: me.id, role: me.role } };
}

describe("E1's rule", () => {
  it("Daniel: grading oldest first, three questions by name, Chiara's request, no open report", async () => {
    const { d, who } = await as("daniel");
    const v = todayFor(d, who, ALL, "2026-10-13", NOW, ZONE);
    expect(v.needs.map((n) => [n.kind, n.count])).toEqual([
      ["grade", 5],
      ["questions", 3],
      ["extensions", 1],
    ]);
    expect(v.total).toBe(9);
    expect(v.needs[0]!.first).toMatchObject({ name: "Tiago Almeida", what: "Unit 3 opinion paragraph" });
    expect(v.needs[1]!.names).toEqual(["Mei Lin", "Kenji Sato", "Tiago Almeida"]);
    expect(v.needs[2]!.first).toMatchObject({ name: "Chiara Bianchi", what: "A complaint e-mail" });
    expect(v.termWeek).toEqual({ n: 5, of: 14 });
  });
  it("this week from today: sessions 9 (today, the live panel) and 10; Unit 5 opens Thursday at 19:00", async () => {
    const { d, who } = await as("daniel");
    const b1 = scopesFor(d, who).find((s) => s.label === "B1 Evenings — Term 1")!;
    const v = todayFor(d, who, b1.scope, "2026-10-13", NOW, ZONE);
    expect(v.week.map((w) => [w.session["n"], w.today, w.recorded, w.students])).toEqual([
      [9, true, true, 14],
      [10, false, true, 14],
    ]);
    expect(v.next).toEqual({ module: "Unit 5", at: "2026-10-15T18:00:00.000Z" });
  });
  it("an open report counts for the teacher, never for the assistant", async () => {
    const { d, who } = await as("daniel");
    d.reports = [{ ...d.reports[0]!, state: "open" }];
    expect(todayFor(d, who, ALL, "2026-10-13", NOW, ZONE).needs.find((n) => n.kind === "reports")).toMatchObject({ count: 1, first: { what: "" } });
    const leonor = await as("leonor");
    leonor.d.reports = d.reports;
    expect(todayFor(leonor.d, leonor.who, ALL, "2026-10-13", NOW, ZONE).needs.map((n) => n.kind)).toEqual(["grade", "questions"]);
  });
  it("Kofi: his own course, no class, and no names (he reads no people)", async () => {
    const { d, who } = await as("kofi");
    expect(d.people).toEqual([]);
    expect(scopesFor(d, who).map((s) => s.label)).toEqual(["Pronunciation Lab: English sounds"]);
    const v = todayFor(d, who, ALL, "2026-10-13", NOW, ZONE);
    expect(v.week).toEqual([]);
    expect(v.needs.every((n) => n.names.length === 0 && (n.first?.name ?? null) === null)).toBe(true);
  });
  it("the head picks among every class", async () => {
    const { d, who } = await as("head");
    expect(scopesFor(d, who).map((s) => s.label)).toEqual(expect.arrayContaining(["B1 Evenings — Term 1", "Teen B1 — 2026/27", "German A2 Intensive"]));
  });
  it("the sample stands at the comps' 09:20", () => {
    expect(nowOf(sampleStaff("daniel"))).toBe(NOW);
  });
});

const draw = async (persona: Persona) => {
  const port = sampleStaff(persona);
  const preload = await loadToday(port);
  return renderToStaticMarkup(
    <I18nProvider>
      <Today port={port} preload={preload} />
    </I18nProvider>,
  );
};

describe("E1's screen", () => {
  it("Daniel: the comp's words", async () => {
    const out = await draw("daniel");
    for (const w of ["Today", "Tue 13 Oct · week 5 of 14", "Needs you now", "5 to grade", "Tiago Almeida’s Unit 3 opinion paragraph first · handed in", "3 unanswered questions", "Mei Lin, Kenji Sato, Tiago Almeida", "1 extension request", "This week’s classes", "B1 Evenings · session 9", "Recorded · 14 students", "Open the live panel", "Unit 5 opens", "Thu 15 Oct, 19:00"]) expect(out, w).toContain(w);
    expect(out).toContain("Chiara Bianchi · A complaint e-mail · to <bdi");
  });
  it("Leonor: her class only, and where reports and extensions go", async () => {
    const out = await draw("leonor");
    expect(out).toContain("Only B1 Evenings. Reports and extensions go to Daniel Okafor and Sofia Brandão.");
    expect(out).not.toContain("extension request");
  });
  it("Kofi: the D50 line, no week", async () => {
    const out = await draw("kofi");
    expect(out).toContain("You see students as first name and initial. No export.");
    expect(out).not.toContain("This week’s classes");
  });
});
