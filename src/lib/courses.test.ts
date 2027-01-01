/**
 * E2's rule: who writes which Details field (held to `roles.ts`), the list's moves by role, an instructor's edit sent
 * back to review (D50), and what a Ways-in save writes.
 */
import { describe, expect, it } from "vitest";

import { ROLES } from "../manifest/roles.ts";
import { awaitsReopen, detailsPatch, DETAIL_FIELDS, priceOf, priceValue, stateMoves, waysFormOf, waysWrites, WRITES } from "./courses.ts";

const limits = (role: string) => (ROLES.find((r) => r.key === role)!.limits as Record<string, { writable?: string[] }>)["courses"]?.writable ?? null;

describe("who writes a course's Details", () => {
  it("is each role's writable columns, as roles.ts gives them", () => {
    for (const role of ["teacher", "instructor"] as const) {
      const writable = limits(role)!;
      expect(WRITES[role].every((f) => writable.includes(f)), role).toBe(true);
      expect(DETAIL_FIELDS.filter((f) => writable.includes(f)).sort(), role).toEqual([...WRITES[role]].sort());
    }
    // The head holds every write but the settings and the staff (no limit on courses).
    expect(limits("head")).toBeNull();
  });
  it("a teacher's patch drops what the role may not write", () => {
    expect(detailsPatch("teacher", { title: "A", subtitle: "" }, { title: "B", subtitle: "New" })).toEqual({ subtitle: "New" });
  });
  it("an instructor changes a course in draft or in review; a published one waits for the head to reopen it (D50, T19b A6)", () => {
    expect(detailsPatch("instructor", { title: "A", state: "published" }, { title: "B" })).toEqual({});
    expect(awaitsReopen("instructor", { state: "published" })).toBe(true);
    expect(detailsPatch("instructor", { title: "A", state: "review" }, { title: "B" })).toEqual({ title: "B" });
    expect(detailsPatch("instructor", { title: "A", state: "draft" }, { title: "B" })).toEqual({ title: "B" });
    expect(awaitsReopen("teacher", { state: "published" })).toBe(false);
  });
});

describe("the list's moves", () => {
  it("the head publishes a draft or a review; a teacher and an instructor send a draft for review", () => {
    expect(stateMoves("head", { state: "draft" })).toEqual(["publish"]);
    expect(stateMoves("owner", { state: "review" })).toEqual(["publish"]);
    expect(stateMoves("teacher", { state: "draft" })).toEqual(["review"]);
    expect(stateMoves("teacher", { state: "review" })).toEqual([]);
    expect(stateMoves("instructor", { state: "published" })).toEqual([]);
    // The head reopens an instructor's published course for their next change (T19b A6).
    expect(stateMoves("head", { state: "published", owner: "instructor" })).toEqual(["review"]);
    expect(stateMoves("head", { state: "published", owner: "school" })).toEqual([]);
    // The teacher's state is limited to draft and review in roles.ts.
    const teacher = ROLES.find((r) => r.key === "teacher")!.limits as Record<string, { writableValues?: Record<string, string[]> }>;
    expect(teacher["courses"]!.writableValues).toEqual({ state: ["draft", "review"] });
  });
});

describe("prices and the ways in", () => {
  const course = { id: 2, title: "Business English Emails", kind: "recorded", state: "published", credit_able: true };
  const offer = { id: 2, course_id: 2, bundle: false, seats: false, price: 59, parts: 1, part_price: null, kind: "recorded", state: "on_sale", refund_rule: "law" };
  const pc = [{ id: 3, plan_id: 2, course_id: 2 }];
  it("reads a price as typed", () => {
    expect([priceValue("59"), priceValue("59,90"), priceValue(" 420.00 "), priceValue("abc"), priceValue("1.234")]).toEqual([59, 59.9, 420, null, null]);
  });
  it("shows Free for an open course and the offer's price otherwise", () => {
    expect(priceOf([offer], course)).toEqual({ amount: 59 });
    expect(priceOf([offer], { ...course, open: true })).toBe("free");
    expect(priceOf(null, course)).toBeNull();
  });
  it("a save writes only what changed: parts at a third, a plan in and out, the refund rule", () => {
    const form = { ...waysFormOf(course, offer, pc), parts: true, price: "60", plans: ["1"], refund: "d30", credit: false };
    expect(waysWrites(course, offer, pc, form)).toEqual({ course: { credit_able: false }, offer: { update: { price: 60, parts: 3, part_price: 20, refund_rule: "d30" } }, addPlans: ["1"], removePlans: ["2"] });
    expect(waysWrites(course, offer, pc, { ...form, price: "lots" })).toBe("price");
  });
  it("a course with no offer gets one at the price typed: on sale if published, a draft if not", () => {
    const w = waysWrites({ ...course, state: "draft" }, null, [], { ...waysFormOf(course, null, []), price: "39" });
    expect(w).toMatchObject({ offer: { create: { course_id: 2, price: 39, parts: 1, state: "draft", refund_rule: "law" } } });
  });
  it("a save puts a price that waits on sale once the course is published, and leaves a paused one", () => {
    const save = (state: string, its: object, price = "59") => {
      const o = { ...offer, ...its };
      return waysWrites({ ...course, state }, o, pc, { ...waysFormOf(course, o, pc), price });
    };
    expect(save("published", { state: "draft" })).toMatchObject({ offer: { update: { state: "on_sale" } } });
    expect(save("published", { state: "draft", price: 0 })).toMatchObject({ offer: { update: { price: 59, state: "on_sale" } } });
    expect(save("published", { state: "draft", price: 0 }, "0")).toMatchObject({ offer: null });
    expect(save("draft", { state: "draft" })).toMatchObject({ offer: null });
    expect(save("published", { state: "paused" })).toMatchObject({ offer: null });
  });
});
