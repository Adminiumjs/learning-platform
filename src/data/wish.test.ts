import { describe, expect, it } from "vitest";

import { keepWish, takeWish } from "./wish.ts";

const shelf = () => {
  const kept = new Map<string, string>();
  return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
const wish = { view: "enrol", rest: "7_o3", age: "minor" } as const;

describe("what somebody was doing when they were sent to their e-mail", () => {
  it("is there for them in the tab the link opens, once", () => {
    const at = shelf();
    keepWish("Nora@Example.com ", wish, 1_000, at);
    expect(takeWish("nora@example.com", 2_000, at)).toEqual(wish);
    expect(takeWish("nora@example.com", 2_000, at)).toBeNull();
  });
  it("is never another person's, and is gone once somebody else has signed in", () => {
    const at = shelf();
    keepWish("nora@example.com", wish, 1_000, at);
    expect(takeWish("leo@example.com", 2_000, at)).toBeNull();
    expect(at.kept.size).toBe(0);
  });
  it("lasts an hour, and keeps no address and no name", () => {
    const at = shelf();
    keepWish("nora@example.com", wish, 1_000, at);
    expect([...at.kept.values()].join()).not.toContain("nora");
    expect(takeWish("nora@example.com", 1_000 + 3_600_001, at)).toBeNull();
  });
  it("opens only pages a visitor is sent to the sign-in from", () => {
    const at = shelf();
    for (const [view, rest] of [["signin", null], ["legal", "terms"], ["https://example.com", null]] as const) {
      keepWish("nora@example.com", { view: view as never, rest, age: null }, 1_000, at);
      expect(takeWish("nora@example.com", 2_000, at)).toEqual({ view: null, rest: null, age: null });
    }
    keepWish("nora@example.com", { view: "course", rest: "../x", age: "old" as never }, 1_000, at);
    expect(takeWish("nora@example.com", 2_000, at)).toEqual({ view: "course", rest: null, age: null });
    at.setItem("learning-wish", "{broken");
    expect(takeWish("nora@example.com", 2_000, at)).toBeNull();
  });
});
