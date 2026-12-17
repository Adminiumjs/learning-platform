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

describe("the weekly summary waits", () => {
  it.todo("a guardian's live source answers wardWeek through lib/week.ts once LA10 lets a guardian read the ward's rows");
  it.todo("the Monday mail goes to each active guardian link, and none for an empty week, once LA19 runs a scheduled job");
});
