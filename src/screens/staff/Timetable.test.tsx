/**
 * O2 Terms and timetable on the sample: the comp's slots, changes and term; pasted holidays keep dates only; a
 * one-off change is checked against the class's days and term.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import manifest from "../../../manifest.json" with { type: "json" };
import { NoTerms, TERMS_PAGE } from "./NoTerms.tsx";
import Timetable, { addChange, addHolidays, breaksOf, loadTimetable, parseHolidays, weeksOf } from "./Timetable.tsx";

const t = translator("en-US");
const termOne = (d: Awaited<ReturnType<typeof loadTimetable>>) => d.terms.find((x) => x["school_year"] === "2026/27" && x["name"] === "Term 1")!;

describe("O2's reading", () => {
  it("counts Term 1's weeks and finds its break and holidays", async () => {
    const d = await loadTimetable(sampleStaff("rui"));
    const term = termOne(d);
    expect(weeksOf(term)).toBe(14);
    const { breaks, holidays } = breaksOf(d, term);
    expect(breaks.map((b) => b["name"])).toEqual(["Winter break"]);
    expect(holidays).toHaveLength(4);
  });
  it("keeps dates and names from a pasted list, and returns the rest", () => {
    expect(parseHolidays("2026-10-05 Implantação da República\nnot a date\n\n2026-11-01 – Todos os Santos")).toEqual({
      days: [
        { on: "2026-10-05", name: "Implantação da República" },
        { on: "2026-11-01", name: "Todos os Santos" },
      ],
      skipped: ["not a date"],
    });
  });
});

describe("O2's writes, as the office", () => {
  it("adds only the pasted days not already there", async () => {
    const port = sampleStaff("rui");
    const d = await loadTimetable(port);
    expect(await addHolidays(port, d, termOne(d), "2026-10-05 Implantação da República\n2026-12-25 Natal", t)).toEqual({ added: 1, skipped: [] });
    await expect(addHolidays(port, d, termOne(d), "nothing", t)).rejects.toThrow("No dates");
  });
  it("a change must fall on a day the class meets, in its term", async () => {
    const port = sampleStaff("rui");
    const d = await loadTimetable(port);
    const base = { classId: "2", room: "", staffId: "", note: "" };
    await expect(addChange(port, d, { ...base, on: "2026-10-20", kind: "cancelled" }, t)).rejects.toThrow("doesn’t meet");
    await expect(addChange(port, d, { ...base, on: "2027-01-04", kind: "cancelled" }, t)).rejects.toThrow("outside");
    await expect(addChange(port, d, { ...base, on: "2026-10-19", kind: "substitute" }, t)).rejects.toThrow("Pick who");
    expect(await addChange(port, d, { ...base, on: "2026-10-19", kind: "room", room: "Room 5" }, t)).toMatchObject({ kind: "room", room: "Room 5", slot_id: 3, on_date: "2026-10-19" });
  });
  it("finance may not change the timetable", async () => {
    const port = sampleStaff("beatriz");
    const d = await loadTimetable(port);
    await expect(addChange(port, d, { classId: "2", room: "", staffId: "", note: "", on: "2026-10-19", kind: "cancelled" }, t)).rejects.toThrow();
  });
});

describe("O2 board", () => {
  it("draws the comp", async () => {
    const port = sampleStaff("rui");
    staff.set({ port, school: "Tessera Languages" });
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Timetable port={port} preload={await loadTimetable(port)} />
      </I18nProvider>,
    );
    for (const s of ["Weekly slots", "B1 Evenings — Term 1", "Tue, Thu · ", "19:00–20:30", "online · ", "meet.example.com/tessera-b1", "Teen B1 — 2026/27", "Mon, Wed, Fri · ", "Room 2", "German A2 Intensive", "Sat · ", "10:00–13:00"]) expect(out).toContain(s);
    for (const s of ["One-off changes", "Add a change", "Wed 14 Oct", "Room 4, not Room 2", "Fri 16 Oct", "Tomás Reis teaches", "Students and guardians get an e-mail."]) expect(out).toContain(s);
    for (const s of ["Term 1 · 2026/27", "14 weeks", "Mon 14 Sep – Fri 18 Dec", "Winter break", "Mon 21 Dec – Sun 3 Jan", "Mon 5 Oct · Sun 1 Nov · Tue 1 Dec · Tue 8 Dec", "Paste the official list", "We keep the dates only."]) expect(out).toContain(s);
  });
});

describe("no term yet", () => {
  const draw = (can: boolean) =>
    renderToStaticMarkup(
      <I18nProvider>
        <NoTerms port={{ me: () => ({ can: (table: string, action: string) => can && table === "terms" && action === "create" }) as never }} />
      </I18nProvider>,
    );
  it("names Adminium's page, with a link for who may add one, and the office for everybody else", () => {
    expect(draw(true)).toContain('href="/p/lp-terms"');
    expect(draw(true)).not.toContain("Ask the school office");
    expect(draw(false)).not.toContain("href=");
    expect(draw(false)).toContain("Ask the school office to add one.");
    expect(manifest.pages.some((p) => `/p/${p.ref}` === TERMS_PAGE)).toBe(true);
  });
});
