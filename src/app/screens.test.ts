import { describe, expect, it } from "vitest";

import { buildManifest } from "../manifest/build.ts";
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
  it("S2 draws its outline on a connected build (LA24); an open course's start waits on its open lessons entry", () => {
    for (const name of Object.values(SCREEN_PARTS).flatMap((p) => Object.values(p ?? {}))) expect(DOORS.some((d) => d.name === name), name).toBe(true);
    expect(partOffered("course", "outline", "public")).toBe(true);
    expect(partOffered("course", "openStart", "public")).toBe(false);
    expect(partOffered("course", "outline", "sample")).toBe(true);
  });
  it("a course's id is one path segment, never a slash", () => {
    const course = SURFACE_PARAMS.find((p) => p.view === "course")!;
    expect(course.rest.test("42")).toBe(true);
    expect(course.rest.test("a/b")).toBe(false);
  });
  it("S6's 'keep me signed in' is offered on a connected build (LA13), with the school's limits", () => {
    expect(waitsOf("signin")).toEqual([]);
    const identity = (buildManifest() as { publicAccess: { table: string; claim?: { remember?: { days: number; idleDays: number; setting?: unknown } } }[] }).publicAccess.find((e) => e.table === "people" && e.claim !== undefined)!;
    expect(identity.claim!.remember).toMatchObject({ days: 30, idleDays: 7, setting: { days: { table: "settings", column: "keep_signed_in_days" }, idleDays: { table: "settings", column: "idle_days" } } });
  });
  it("S4 is served (Adminium's memberships); S5's waiting list is, with a class's places (LA24); buying, free and credit ways wait", () => {
    expect(offered("membership", "public")).toBe(true);
    expect(partOffered("enrol", "waiting", "public")).toBe(true);
    for (const part of ["checkout", "free", "credit", "guardian"]) expect(partOffered("enrol", part, "public"), part).toBe(false);
    for (const part of ["checkout", "free", "credit", "guardian", "waiting"]) expect(partOffered("enrol", part, "sample"), part).toBe(true);
    expect(waitsOf("enrol")).toEqual([]);
  });
  it.todo("S5 buys, in parts or a bundle, on a connected build once the purchase door lands (`checkout`: a purchase as a payable; LA16's evidence is in)");
  it.todo("S5 enrols free and uses a credit on a connected build once Adminium has an enrol door (LA36: an enrolment is a gate's source, D43)");
  it.todo("S5 asks a minor's guardian to approve and pay once the purchase door lands (`checkout`; LA10's approvals entry is in)");
  it("S7's week, S15 and S16 are offered on a connected build (LA1: a class's sessions; LA20: the code), and S15's calendar link (LA7)", () => {
    for (const v of ["day", "learning", "schedule", "live"] as const) expect([offered(v, "public"), offered(v, "sample")], v).toEqual([true, true]);
    expect(partOffered("day", "week", "public")).toBe(true);
    for (const part of ["feed", "reset"]) expect(partOffered("schedule", part, "public"), part).toBe(true);
    // Asking the teacher during the class is a post in the course's talk (LA35): left out of the panel until then.
    expect(partOffered("live", "ask", "public")).toBe(false);
  });
  it("S8 and S19 are offered on a connected build (LA1–LA3: a held lesson, its media, progress and notes); S9 and S10 wait on LA35", () => {
    for (const v of ["lesson", "messages"] as const) expect(offered(v, "public"), v).toBe(true);
    expect(waitsOf("class")).toEqual(["LA35"]);
    expect(waitsOf("rooms")).toEqual(["LA35"]);
    for (const v of ["lesson", "class", "rooms", "messages"] as const) expect(offered(v, "sample"), v).toBe(true);
  });
  it.todo("S9 and S10 are offered on a connected build once a course's own rows are held through the course (LA35)");
  it("S11, the Work list and S12 wait on LA35, S13 on Forms' quizzes (CR-FORMS); the sample draws them", () => {
    expect(waitsOf("work")).toEqual(["LA35"]);
    expect(waitsOf("assignment")).toEqual(["LA35"]);
    expect(waitsOf("peer")).toEqual(["LA35"]);
    expect(waitsOf("quiz")).toEqual(["CR-FORMS"]);
    for (const v of ["work", "assignment", "peer", "quiz"] as const) expect([offered(v, "public"), offered(v, "sample")], v).toEqual([false, true]);
  });
  it.todo("S11 and the Work list are offered on a connected build once a course's work is held through the course (LA35)");
  it.todo("S12 is offered on a connected build once the work's rubric and feedback are held through the course (LA35)");
  it.todo("S13 is offered on a connected build once Forms serves quiz forms (CR-FORMS, T12; the quiz door LA4 is in)");
  it("S20's devices, download and guardian links, S21's seats and the guardian's G1/G2 are served (LA13, LA25, LA10, LA6)", () => {
    for (const v of ["account", "team", "students", "student", "week"] as const) expect(offered(v, "public"), v).toBe(true);
    for (const part of ["follow", "devices", "download"]) expect(partOffered("account", part, "public"), part).toBe(true);
    expect(partOffered("student", "absence", "public")).toBe(true);
    // A guardian's invitation is the outbox's mail (T17), shipped with LA44; its page proves the address with the code.
    expect(waitsOf("invite")).toEqual(["LA44"]);
  });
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
