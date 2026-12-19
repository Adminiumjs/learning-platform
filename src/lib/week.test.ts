import { describe, expect, it } from "vitest";

import { inWeek, isEmpty, lastWeek, nextWeekOf, weekOf } from "./week.ts";

describe("the weekly summary's week", () => {
  it("Monday 12 Oct, Tuesday 13 Oct or Sunday 18 Oct all sum up 5–9 Oct; notices are 12–16 Oct", () => {
    for (const d of ["2026-10-12", "2026-10-13T09:20:00Z", "2026-10-18"]) expect(lastWeek(d)).toEqual({ from: "2026-10-05", to: "2026-10-09" });
    expect(nextWeekOf(lastWeek("2026-10-13"))).toEqual({ from: "2026-10-12", to: "2026-10-16" });
    expect(lastWeek("2027-01-04")).toEqual({ from: "2026-12-28", to: "2027-01-01" });
  });
  it("counts what the comp shows: 3 of 3 classes, 1 handed in, 1 due, Test 1 16 / 20", () => {
    const r = lastWeek("2026-10-13");
    const w = weekOf(r, {
      sessions: [
        { startsAt: "2026-10-05T14:00:00Z", cancelled: false },
        { startsAt: "2026-10-07T14:00:00Z", cancelled: false },
        { startsAt: "2026-10-09T14:00:00Z", cancelled: false },
        { startsAt: "2026-10-08T14:00:00Z", cancelled: true },
        { startsAt: "2026-10-12T14:00:00Z", cancelled: false },
      ],
      marks: [
        { on: "2026-10-05", mark: "present" },
        { on: "2026-10-07", mark: "late" },
        { on: "2026-10-09", mark: "present" },
        { on: "2026-10-02", mark: "present" },
      ],
      handIns: ["2026-10-06T18:00:00Z", "2026-10-01T18:00:00Z", null],
      open: [
        { title: "Vocabulary 3", dueAt: "2026-10-15T21:59:00Z", handedIn: false },
        { title: "Reading 2", dueAt: "2026-10-15T21:59:00Z", handedIn: true },
        { title: "Overdue", dueAt: "2026-10-08T21:59:00Z", handedIn: false },
      ],
      grades: [
        { title: "Test 1", mark: 16, outOf: 20, released: true, gradedAt: "2026-10-08T10:00:00Z" },
        { title: "Draft mark", mark: 12, outOf: 20, released: false, gradedAt: "2026-10-08T10:00:00Z" },
        { title: "Older", mark: 18, outOf: 20, released: true, gradedAt: "2026-09-30T10:00:00Z" },
      ],
    });
    expect(w).toEqual({ present: 3, classes: 3, handedIn: 1, due: ["Vocabulary 3"], grades: [{ title: "Test 1", mark: 16, outOf: 20 }] });
    expect(isEmpty(w, 0)).toBe(false);
    expect(isEmpty({ present: 0, classes: 0, handedIn: 0, due: [], grades: [] }, 0)).toBe(true);
    expect(inWeek(r, null)).toBe(false);
  });
});

describe("the weekly summary on a live install (LA10)", () => {
  it("a guardian's live source answers wardWeek through lib/week.ts, from the ward's rows read for them", async () => {
    const { publicSource } = await import("../data/publicSource.ts");
    const asked: string[] = [];
    const raw = {
      ref: async (name: string) => `learning_platform_${name}_verified`,
      send: async (_method: string, path: string, _body?: unknown, headers: Record<string, string> = {}) => {
        asked.push(`${path} for ${headers["x-adminium-public-for"] ?? "-"}`);
        if (path === "/public/guardians") return { data: { following: [{ id: "1", state: "active", person: { key: "7", name: "Leo Santos" }, guardianProved: true, studentAccepted: false, officeConfirmed: true, reaches: true }], followedBy: [] } };
        if (path.includes("attendance")) return { data: [{ id: 1, session_at: "2026-10-06T17:00:00Z", mark: "present" }, { id: 2, session_at: "2026-10-08T17:00:00Z", mark: "absent" }, { id: 3, session_at: "2026-09-29T17:00:00Z", mark: "present" }] };
        if (path.includes("grades")) return { data: [{ id: 1, mark: "16.00", graded_at: "2026-10-07T12:00:00Z" }] };
        return { data: [] };
      },
    };
    const week = await publicSource({} as never, raw as never).wardWeek("7", "2026-10-13");
    expect([week.from, week.to, week.present, week.classes, week.grades.map((g) => g.mark)]).toEqual(["2026-10-05", "2026-10-09", 1, 2, [16]]);
    expect(asked.filter((a) => a.includes("records"))).toEqual(["/public/records/learning_platform_attendance_verified?limit=200 for 7", "/public/records/learning_platform_grades_verified?limit=200 for 7"]);
  });
  it("the Monday mail goes to the guardian of each active link (K4: a mail by the week, LA41)", async () => {
    const { ALL_PRODUCERS } = await import("../manifest/mail.ts");
    const monday = ALL_PRODUCERS.filter((p) => p.kind === "guardian_week");
    expect(monday).toMatchObject([{ every: { table: "guardian_links", day: "monday", where: { column: "state", eq: "active" } }, each: { from: "id", through: [{ table: "guardian_links", to: "guardian_id" }] } }]);
  });
});
