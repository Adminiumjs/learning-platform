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
  it("the fidelity audit: every one of the 85 doors is placed on a screen or a part of one", () => {
    const placed = new Set([...Object.values(SCREEN_DOORS).flat(), ...Object.values(SCREEN_PARTS).flatMap((p) => Object.values(p ?? {}))]);
    expect(DOORS).toHaveLength(85);
    expect(DOORS.filter((d) => !placed.has(d.name)).map((d) => d.name)).toEqual([]);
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
  it("S4 is served today (Adminium's memberships); of S5's ways only the waiting list is, and it needs a class's places (LA24)", () => {
    expect(offered("membership", "public")).toBe(true);
    expect(partOffered("enrol", "waiting", "public")).toBe(true);
    for (const part of ["checkout", "free", "credit", "guardian"]) expect(partOffered("enrol", part, "public"), part).toBe(false);
    for (const part of ["checkout", "free", "credit", "guardian", "waiting"]) expect(partOffered("enrol", part, "sample"), part).toBe(true);
  });
  it.todo("S5 buys, in parts or a bundle, on a connected build once LA16 lands (sale evidence: the checkout)");
  it.todo("S5 enrols free and uses a credit on a connected build once LA1 lands (gate conditions)");
  it.todo("S5 asks a minor's guardian to approve and pay once LA10 lands");
  it.todo("S2 offers the waiting list on a connected build once LA24 lands (a class's places)");
  it("S7 is served today (enrolments); its week, S15 and S16 wait on LA1, the calendar link on LA7", () => {
    expect(offered("day", "public")).toBe(true);
    expect(offered("learning", "public")).toBe(true);
    expect(partOffered("day", "week", "public")).toBe(false);
    expect(waitsOf("schedule")).toEqual(["LA1"]);
    expect(waitsOf("live")).toEqual(["LA1", "LA3"]);
    for (const part of ["feed", "reset"]) expect(partOffered("schedule", part, "public"), part).toBe(false);
    for (const v of ["day", "learning", "schedule", "live"] as const) expect(offered(v, "sample"), v).toBe(true);
  });
  it.todo("S7b and S7c draw the week, and S15 is offered, on a connected build once LA1 lands (a class's sessions, a course's work)");
  it.todo("S16 is offered on a connected build once LA1 and LA3 land (the session, its code, its recording)");
  it.todo("S15's calendar link is offered once LA7 lands (the private feed and its reset)");
  it("S19 is served today (the learner's conversations); S8 waits on LA1 and LA3, S9 and S10 on LA1", () => {
    expect(offered("messages", "public")).toBe(true);
    expect(waitsOf("lesson")).toEqual(["LA1", "LA3"]);
    expect(waitsOf("class")).toEqual(["LA1"]);
    expect(waitsOf("rooms")).toEqual(["LA1"]);
    for (const v of ["lesson", "class", "rooms", "messages"] as const) expect(offered(v, "sample"), v).toBe(true);
  });
  it.todo("S8 is offered on a connected build once LA1 and LA3 land (the lesson's rows, progress, notes; its media)");
  it.todo("S9 and S10 are offered on a connected build once LA1 lands (posts, reports, rooms of a course the learner holds)");
  it("S11 and the Work list wait on LA1 (S11's files on LA14), S12 on LA1, S13 on LA4; the sample draws them", () => {
    expect(waitsOf("work")).toEqual(["LA1"]);
    expect(waitsOf("assignment")).toEqual(["LA1", "LA14"]);
    expect(waitsOf("peer")).toEqual(["LA1"]);
    expect(waitsOf("quiz")).toEqual(["LA4"]);
    for (const v of ["work", "assignment", "peer", "quiz"] as const) expect([offered(v, "public"), offered(v, "sample")], v).toEqual([false, true]);
  });
  it.todo("S11 and the Work list are offered on a connected build once LA1 lands (the brief, the learner's draft); files once LA14 lands (the scan)");
  it.todo("S12 is offered on a connected build once LA1 lands (the work's rubric; sending feedback)");
  it.todo("S13 is offered on a connected build once LA4 lands (the attempt on the server's clock, its questions, its score)");
  it("S14, S14r and S22 are served today (S22's name row is left out until the source reads a name)", () => {
    for (const v of ["grades", "report", "check"] as const) expect([offered(v, "public"), offered(v, "sample")], v).toEqual([true, true]);
  });
  it.todo("S22's name row is drawn on a connected build once the name formula lands (D53)");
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
    expect(menuItems("visitor", () => true).map((i) => i.id)).toEqual(["courses", "programmes", "plans"]);
    expect(menuItems("visitor", () => false)).toEqual([]);
    expect(menuItems("academy", () => true, true)).toHaveLength(5);
  });
});
