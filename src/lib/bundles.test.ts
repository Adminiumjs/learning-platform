import { describe, expect, it } from "vitest";

import { bundleProblem, priceMove, savingOf, struckThrough, sumOf } from "./bundles.ts";

const prices: Record<string, number | null> = { c2: 59, c3: 59, c7: 290, c9: null };
const priceOf = (c: string) => prices[c] ?? null;

describe("a bundle", () => {
  it("Work English: two courses at 59, for 99, saves 19", () => {
    expect(bundleProblem({ title: "Work English", courseIds: ["c2", "c3"], price: 99 }, priceOf)).toBeNull();
    expect(savingOf(99, sumOf(["c2", "c3"], priceOf)!)).toBe(19);
  });
  it("refuses: no title, one course, a course not sold alone, a bad price, no saving", () => {
    expect(bundleProblem({ title: " ", courseIds: ["c2", "c3"], price: 99 }, priceOf)).toEqual({ kind: "title" });
    expect(bundleProblem({ title: "X", courseIds: ["c2", "c2"], price: 50 }, priceOf)).toEqual({ kind: "courses" });
    expect(bundleProblem({ title: "X", courseIds: ["c2", "c9"], price: 50 }, priceOf)).toEqual({ kind: "not_sold", courseId: "c9" });
    expect(bundleProblem({ title: "X", courseIds: ["c2", "c3"], price: 0 }, priceOf)).toEqual({ kind: "price" });
    expect(bundleProblem({ title: "X", courseIds: ["c2", "c3"], price: 99.999 }, priceOf)).toEqual({ kind: "price" });
    expect(bundleProblem({ title: "X", courseIds: ["c2", "c3"], price: 118 }, priceOf)).toEqual({ kind: "no_saving", sum: 118 });
  });
});

describe("D59: the lowest of the 30 days before a cut", () => {
  it("a cut strikes through the price that ended; a second cut within 30 days keeps the lower", () => {
    const first = priceMove({ price: 99, lowest30: null, since: "2026-09-01T00:00:00Z" }, 89, "2026-10-01T00:00:00Z");
    expect(first).toEqual({ price: 89, price_since: "2026-10-01T00:00:00Z", lowest_30d: 99 });
    const second = priceMove({ price: 89, lowest30: 99, since: "2026-10-01T00:00:00Z" }, 79, "2026-10-10T00:00:00Z");
    expect(second.lowest_30d).toBe(89);
    // A cut more than 30 days after the last change: only the price that just ended counts.
    expect(priceMove({ price: 89, lowest30: 60, since: "2026-08-01T00:00:00Z" }, 79, "2026-10-10T00:00:00Z").lowest_30d).toBe(89);
    expect(priceMove({ price: 89, lowest30: 99, since: "2026-10-01T00:00:00Z" }, 109, "2026-10-10T00:00:00Z").lowest_30d).toBeNull();
  });
  it("shown struck through for 30 days, while higher", () => {
    const now = { price: 89, lowest30: 99, since: "2026-10-01T00:00:00Z" };
    expect(struckThrough(now, "2026-10-13T09:20:00Z")).toBe(99);
    expect(struckThrough(now, "2026-10-31T00:00:00Z")).toBeNull();
    expect(struckThrough({ ...now, lowest30: 80 }, "2026-10-13T09:20:00Z")).toBeNull();
  });
});
