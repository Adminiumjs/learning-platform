import { describe, expect, it } from "vitest";

import { parseMark, resultOn, resultShare, weightsProblem, type BookCategory, type BookItem } from "./gradebook.ts";

const cats: BookCategory[] = [
  { id: "h", name: "Homework", weight: 30 },
  { id: "q", name: "Quizzes", weight: 30 },
  { id: "f", name: "Final", weight: 40 },
];
const items: BookItem[] = [
  { id: "h1", categoryId: "h", outOf: 100 },
  { id: "h2", categoryId: "h", outOf: 100 },
  { id: "q1", categoryId: "q", outOf: 100 },
  { id: "f1", categoryId: "f", outOf: 100 },
];
const marks = (m: Record<string, number>) => (id: string) => m[id] ?? null;

describe("the weighted result", () => {
  it("counts only the categories marked so far, each by its weight", () => {
    // Homework 80, Quizzes 70, Final not yet: (30×80 + 30×70) / 60 = 75.
    expect(resultOn(resultShare(cats, items, marks({ h1: 70, h2: 90, q1: 70 }), "percent"), "percent")).toBe(75);
    expect(resultOn(resultShare(cats, items, marks({ h1: 70, h2: 90, q1: 70, f1: 50 }), "percent"), "percent")).toBe(65);
  });
  it("nothing marked is no result, never a zero", () => {
    expect(resultShare(cats, items, marks({}), "percent")).toBeNull();
  });
  it("on 0–20: shares of what each item is out of", () => {
    const c: BookCategory[] = [{ id: "c", name: "Classwork", weight: 40 }, { id: "t", name: "Tests", weight: 60 }];
    const i: BookItem[] = [{ id: "s", categoryId: "c", outOf: 20 }, { id: "w", categoryId: "c", outOf: 20 }, { id: "p", categoryId: "t", outOf: null }];
    expect(resultOn(resultShare(c, i, marks({ s: 15, w: 14, p: 16 }), "twenty"), "twenty")).toBe(15.4);
  });
  it("with no weights every item counts the same; an item with no category takes what the weights leave", () => {
    expect(resultOn(resultShare([], items, marks({ h1: 50, q1: 100 }), "percent"), "percent")).toBe(75);
    const two: BookCategory[] = [{ id: "h", name: "Homework", weight: 60 }];
    expect(resultOn(resultShare(two, [{ id: "a", categoryId: "h", outOf: 100 }, { id: "b", categoryId: null, outOf: 100 }], marks({ a: 50, b: 100 }), "percent"), "percent")).toBe(70);
  });
  it("a mark above its item's top counts as full marks", () => {
    expect(resultShare([], [{ id: "a", categoryId: null, outOf: 10 }], marks({ a: 12 }), "percent")).toBe(1);
  });
});

describe("weights and marks as typed", () => {
  it("weights: a name each, not twice, 0–100, 100 in all", () => {
    expect(weightsProblem([{ name: "A", weight: 40 }, { name: "B", weight: 60 }])).toBeNull();
    expect(weightsProblem([{ name: "A", weight: 40 }, { name: "B", weight: 50 }])).toEqual({ kind: "sum", sum: 90 });
    expect(weightsProblem([{ name: " ", weight: 100 }])).toEqual({ kind: "name" });
    expect(weightsProblem([{ name: "A", weight: 50 }, { name: "a", weight: 50 }])).toEqual({ kind: "repeat", name: "a" });
    expect(weightsProblem([{ name: "A", weight: 120 }])).toEqual({ kind: "range", name: "A" });
    expect(weightsProblem([])).toBeNull();
  });
  it("a mark: 0 to the item's top, two decimals at most, a comma read as a point; empty clears", () => {
    expect(parseMark("17", 20)).toEqual({ ok: true, mark: 17 });
    expect(parseMark("12,5", 20)).toEqual({ ok: true, mark: 12.5 });
    expect(parseMark("", 20)).toEqual({ ok: true, mark: null });
    expect(parseMark("21", 20)).toEqual({ ok: false });
    expect(parseMark("-1", 20)).toEqual({ ok: false });
    expect(parseMark("1.234", 20)).toEqual({ ok: false });
  });
});
