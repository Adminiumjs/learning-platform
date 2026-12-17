import { describe, expect, it } from "vitest";

import { DOORS } from "../manifest/doors.ts";
import { SURFACE_NAV, SURFACE_PARAMS, type CustomerView } from "../surface-nav.ts";
import { MENUS, menuItems } from "./menus.ts";
import { SCREEN_DOORS, SCREEN_PARTS, offered, partOffered, waitsOf } from "./screens.ts";

const customerViews = [...new Set([...SURFACE_NAV, ...SURFACE_PARAMS].filter((e) => e.side === "customer").map((e) => e.view))] as CustomerView[];

describe("screens and their doors", () => {
  it("every customer view names its doors, and every name is a door of doors.ts", () => {
    for (const view of customerViews) expect(SCREEN_DOORS[view], view).toBeDefined();
    for (const names of Object.values(SCREEN_DOORS)) for (const name of names) expect(DOORS.some((d) => d.name === name), name).toBe(true);
  });
  it("no door is claimed by two screens", () => {
    const all = Object.values(SCREEN_DOORS).flat();
    expect(new Set(all).size).toBe(all.length);
  });
  it("S6 is served today, so it is offered on a connected build", () => {
    expect(waitsOf("signin")).toEqual([]);
    expect(offered("signin", "public")).toBe(true);
  });
  it("the sample offers every built screen", () => {
    for (const view of customerViews) expect(offered(view, "sample")).toBe(true);
  });
  it("the catalogue is served today: S1, S2, S3, S17 and S18 are offered on a connected build", () => {
    for (const view of ["home", "course", "compare", "programmes", "saved"] as const) expect(offered(view, "public"), view).toBe(true);
  });
  it("S2's outline and an open course's start wait on their doors (LA24, LA3); the sample draws them", () => {
    for (const name of Object.values(SCREEN_PARTS).flatMap((p) => Object.values(p ?? {}))) expect(DOORS.some((d) => d.name === name), name).toBe(true);
    expect(partOffered("course", "outline", "public")).toBe(false);
    expect(partOffered("course", "openStart", "public")).toBe(false);
    expect(partOffered("course", "outline", "sample")).toBe(true);
  });
  it("a course's id is one path segment, never a slash", () => {
    const course = SURFACE_PARAMS.find((p) => p.view === "course")!;
    expect(course.rest.test("42")).toBe(true);
    expect(course.rest.test("a/b")).toBe(false);
  });
  it.todo("S6's 'keep me signed in' is offered on a connected build once LA13 lands (the school's limits, unticked)");
  it.todo("S2 draws its outline on a connected build once LA24 lands; an open course starts with no sign-in once LA24 and LA3 land");
});

describe("menus by shape (A-shell)", () => {
  it("draws the comps' items in order", () => {
    expect(MENUS.creator.map((i) => i.id)).toEqual(["learn", "courses", "account"]);
    expect(MENUS.academy.map((i) => i.id)).toEqual(["today", "learn", "schedule", "class", "grades"]);
    expect(MENUS.school.map((i) => i.id)).toEqual(["today", "timetable", "work", "grades", "messages"]);
    expect(MENUS.visitor.map((i) => i.id)).toEqual(["courses", "programmes", "plans"]);
    expect(MENUS.guardian.map((i) => i.id)).toEqual(["students", "messages", "invoices"]);
  });
  it("leaves out an item whose screen isn't drawn yet, or isn't offered", () => {
    expect(menuItems("visitor", () => true).map((i) => i.id)).toEqual(["courses", "programmes"]);
    expect(menuItems("visitor", () => false)).toEqual([]);
    expect(menuItems("academy", () => true, true)).toHaveLength(5);
  });
});
