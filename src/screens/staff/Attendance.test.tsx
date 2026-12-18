/**
 * E13 Attendance on the sample: B1 Evenings' grid of the sessions held by Tuesday 09:20, a session's totals, a mark
 * moved on as the teacher and as the assistant, Carla's note for Leo seen, Marta's one-session list; the office reads
 * and sees notes but marks nobody; finance and the instructor don't open it.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import Attendance, { classNotes, GRID, heldSessions, loadAttendance, markAttendance, markOf, nextMark, noteFor, seeNote, totalsOf } from "./Attendance.tsx";
import { classStudents, myClasses, nowOf } from "./teach.ts";

const t = translator("en-US");
const TODAY = "2026-10-13";
const draw = async (persona: Persona, props: Record<string, unknown> = {}) => {
  const port = sampleStaff(persona);
  return renderToStaticMarkup(
    <I18nProvider>
      <Attendance port={port} preload={await loadAttendance(port)} {...props} />
    </I18nProvider>,
  );
};

describe("E13's reading", () => {
  it("B1 Evenings at 09:20 on Tuesday: sessions 1–8 held, the grid shows 4–8; session 8's totals", async () => {
    const port = sampleStaff("daniel");
    const d = await loadAttendance(port);
    const b1 = myClasses(d, port.me())[0]!;
    const held = heldSessions(d, b1["id"], nowOf(port));
    expect(held.map((s) => s["n"])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(held.slice(-GRID).map((s) => s["n"])).toEqual([4, 5, 6, 7, 8]);
    const students = classStudents(b1["id"], d.members, d.people, TODAY);
    const x = totalsOf(d, held[7]!, students, port.zone());
    expect(x.of).toBe(14);
    expect(x.in + x.absent + x.unmarked).toBe(14);
  });
  it("the next mark: nothing → present → late → absent → excused → present", () => {
    expect([nextMark(null), nextMark("present"), nextMark("late"), nextMark("absent"), nextMark("excused")]).toEqual(["present", "late", "absent", "excused", "present"]);
  });
  it("Carla's note covers Leo's Monday, and Marta saw it", async () => {
    const d = await loadAttendance(sampleStaff("marta"));
    const leo = d.people.find((p) => p["name"] === "Leo Santos")!;
    expect(noteFor(d, leo["id"], "2026-10-12")).toMatchObject({ reason: "family", seen_by: "marta" });
    expect(noteFor(d, leo["id"], "2026-10-13")).toBeUndefined();
    const teen = d.classes.find((c) => c["name"] === "Teen B1")!;
    expect(classNotes(d, classStudents(teen["id"], d.members, d.people, TODAY), "2026-10-01")).toHaveLength(1);
  });
  it("draws Daniel's grid with named cells, and Marta's one-session list with Leo's note", async () => {
    const grid = await draw("daniel");
    expect(grid).toContain("B1 Evenings — Term 1 · sessions 4–8");
    expect(grid).toMatch(/aria-label="Aylin Demir, session 8: [A-Za-z ·]+\. Change to /);
    expect(grid).toContain("Press a mark to change it");
    const day = await draw("marta");
    expect(day).toContain("Teen B1 — 2026/27 · Mon 12 Oct, 16:30");
    expect(day).toContain('role="radiogroup"');
    expect(day).toContain("guardian&#x27;s note");
    expect(day).toContain("Carla Santos");
    expect(day).toContain("Seen by Marta");
  });
  it("the office reads the grid without controls; finance and the instructor are told it isn't theirs", async () => {
    const office = await draw("rui");
    expect(office).toContain("Marked by the class&#x27;s teachers and assistants.");
    expect(office).not.toContain('class="cell-btn"');
    expect(await draw("beatriz")).toContain("Attendance is kept by the class");
    expect(await draw("kofi")).toContain("Attendance is kept by the class");
  });
});

describe("E13's writes, each as the role that makes it", () => {
  it("the teacher moves Mei Lin's session 8 mark on; a new mark is written for an unmarked student", async () => {
    const port = sampleStaff("daniel");
    let d = await loadAttendance(port);
    const b1 = myClasses(d, port.me())[0]!;
    const s8 = heldSessions(d, b1["id"], nowOf(port))[7]!;
    const mei = d.people.find((p) => p["name"] === "Mei Lin")!;
    const was = markOf(d, s8["id"], mei["id"]);
    await markAttendance(port, d, s8["id"], mei["id"], nextMark(was));
    d = await loadAttendance(port);
    expect(markOf(d, s8["id"], mei["id"])).toBe(nextMark(was));
    expect(d.attendance.find((a) => a["session_id"] === s8["id"] && a["person_id"] === mei["id"])).toMatchObject({ by: "staff" });
  });
  it("the assistant marks too (Leonor, B1 Evenings)", async () => {
    const port = sampleStaff("leonor");
    const d = await loadAttendance(port);
    const b1 = myClasses(d, port.me())[0]!;
    expect(b1["name"]).toBe("B1 Evenings");
    const s1 = heldSessions(d, b1["id"], nowOf(port))[0]!;
    const aylin = d.people.find((p) => p["name"] === "Aylin Demir")!;
    expect(await markAttendance(port, d, s1["id"], aylin["id"], "late")).toMatchObject({ mark: "late" });
  });
  it("a note is marked seen once, by the person who saw it; the office may too; finance may not mark", async () => {
    const office = sampleStaff("rui");
    const d = await loadAttendance(office);
    const note = { ...d.notes[0]!, seen_at: null, seen_by: null };
    expect(await seeNote(office, note, nowOf(office), t)).toMatchObject({ seen_by: "rui" });
    await expect(seeNote(office, d.notes[0]!, nowOf(office), t)).rejects.toThrow("already seen");
    const finance = sampleStaff("beatriz");
    const fd = await loadAttendance(finance);
    await expect(markAttendance(finance, fd, fd.sessions[0]!["id"], fd.people[0]!["id"], "present")).rejects.toThrow("may not");
    await expect(markAttendance(office, d, d.sessions[0]!["id"], d.people[0]!["id"], "present")).rejects.toThrow("may not");
  });
});
