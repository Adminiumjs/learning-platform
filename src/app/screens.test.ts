import { describe, expect, it } from "vitest";

import { DOORS } from "../manifest/doors.ts";
import { SURFACE_NAV, type CustomerView } from "../surface-nav.ts";
import { MENUS, menuItems } from "./menus.ts";
import { SCREEN_DOORS, offered, waitsOf } from "./screens.ts";

const customerViews = [...new Set(SURFACE_NAV.filter((e) => e.side === "customer").map((e) => e.view))] as CustomerView[];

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
  it.todo("S6's 'keep me signed in' is offered on a connected build once LA13 lands (the school's limits, unticked)");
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
    expect(menuItems("visitor", () => true).map((i) => i.id)).toEqual(["courses"]);
    expect(menuItems("visitor", () => false)).toEqual([]);
    expect(menuItems("academy", () => true, true)).toHaveLength(5);
  });
});
