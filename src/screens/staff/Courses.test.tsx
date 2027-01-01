/**
 * E2 Courses on the sample as each of the comps' people: Daniel's own courses with Ways in locked to him; the head's
 * every course, new, copy, publish, the ways in saved; Kofi's course back in review after an edit; the FernUSG switch
 * on a German school only.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sellWith, waysFormOf } from "../../lib/courses.ts";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import Courses, { copyCourse, coursesFor, loadCourses, moveCourse, newCourse, saveDetails, saveWays, type CoursesData } from "./Courses.tsx";

const t = translator("en-US");
const NOW = "2026-10-13T08:20:00.000Z";
const titles = (rows: Record<string, unknown>[]) => rows.map((c) => c["title"]);

describe("E2's writes, on the sample", () => {
  it("Daniel keeps his own three courses", async () => {
    const port = sampleStaff("daniel");
    expect(titles(coursesFor(await loadCourses(port), port.me()))).toEqual(["B1 Evenings — Term 1", "Business English Emails", "Meetings in English"]);
  });
  it("the head makes a draft, copies a course with its outline, publishes the draft", async () => {
    const port = sampleStaff("head");
    const made = await newCourse(port, "  Advanced Email Writing ", "recorded");
    expect(made).toMatchObject({ title: "Advanced Email Writing", state: "draft", owner: "school" });
    await expect(newCourse(port, " ", "recorded")).rejects.toThrow("title");
    let d = await loadCourses(port);
    const emails = d.courses.find((c) => c["title"] === "Business English Emails")!;
    const copy = await copyCourse(port, emails["id"], NOW, t);
    expect(copy).toMatchObject({ title: "Business English Emails (copy)", state: "draft" });
    const lessons = await port.rows("lessons");
    expect(lessons.filter((l) => l["course_id"] === copy["id"]).length).toBe(lessons.filter((l) => l["course_id"] === emails["id"]).length);
    await moveCourse(port, made, "published");
    d = await loadCourses(port);
    expect(d.courses.find((c) => c["id"] === made["id"])).toMatchObject({ state: "published" });
  });
  it("a price set before the course is published goes on sale with it", async () => {
    const port = sampleStaff("head");
    const made = await newCourse(port, "Pronunciation", "recorded");
    const d = await loadCourses(port);
    await saveWays(port, d, made, { ...waysFormOf(made, null, []), price: "49" }, t);
    const offer = async () => (await port.rows("offers")).find((o) => o["course_id"] === made["id"]);
    expect(await offer()).toMatchObject({ price: 49, state: "draft" });
    const named = (await offer())!;
    // Another price than the one named before, or none named: it stays a draft.
    await moveCourse(port, made, "published", { ...named, price: 39 });
    expect(await offer()).toMatchObject({ state: "draft" });
    await sellWith(port, made, named);
    expect(await offer()).toMatchObject({ price: 49, state: "on_sale" });
  });
  it("a live course's save puts its waiting price on sale, and leaves a paused and an ended one", async () => {
    const port = sampleStaff("head");
    for (const [was, then] of [["draft", "on_sale"], ["paused", "paused"], ["ended", "ended"]] as const) {
      const made = await newCourse(port, `Course ${was}`, "recorded");
      const live = await moveCourse(port, made, "published");
      const offer = await port.create("offers", { title: was, course_id: made["id"], price: 49, parts: 1, kind: "recorded", refund_rule: "law", state: was });
      await saveWays(port, await loadCourses(port), live, { ...waysFormOf(made, offer, []), refund: "d30" }, t);
      expect((await port.rows("offers")).find((o) => o["id"] === offer["id"])).toMatchObject({ refund_rule: "d30", state: then });
    }
  });
  it("the head saves the ways in: a price in parts, a plan added, the refund rule", async () => {
    const port = sampleStaff("head");
    const d: CoursesData = await loadCourses(port);
    const emails = d.courses.find((c) => c["title"] === "Business English Emails")!;
    const form = waysFormOf(emails, d.offers!.find((o) => o["course_id"] === emails["id"])!, d.planCourses);
    await saveWays(port, d, emails, { ...form, price: "60", parts: true, plans: [...form.plans, "1"], refund: "d30" }, t);
    const offer = (await port.rows("offers")).find((o) => o["course_id"] === emails["id"])!;
    expect(offer).toMatchObject({ price: 60, parts: 3, part_price: 20, refund_rule: "d30" });
    expect((await port.rows("plan_courses")).filter((p) => p["course_id"] === emails["id"]).map((p) => p["plan_id"]).sort()).toEqual([1, 2]);
  });
  it("a teacher may not save the ways in, nor make a course", async () => {
    const port = sampleStaff("daniel");
    const d = await loadCourses(port);
    const emails = d.courses.find((c) => c["title"] === "Business English Emails")!;
    await expect(saveWays(port, d, emails, { ...waysFormOf(emails, null, []), price: "70" }, t)).rejects.toThrow();
    await expect(newCourse(port, "Mine", "recorded")).rejects.toThrow();
  });
  it("Daniel's Details write only his columns; Kofi's published course waits for the head, then his edit saves in review", async () => {
    const daniel = sampleStaff("daniel");
    const emails = (await loadCourses(daniel)).courses.find((c) => c["title"] === "Business English Emails")!;
    expect(await saveDetails(daniel, emails, { title: "Renamed", subtitle: "Write clearly at work" })).toMatchObject({ title: "Business English Emails", subtitle: "Write clearly at work" });
    const kofi = sampleStaff("kofi");
    const lab = (await loadCourses(kofi)).courses[0]!;
    expect(lab["state"]).toBe("published");
    expect(await saveDetails(kofi, lab, { subtitle: "Sounds, stress and rhythm" })).toBeNull();
    expect(await saveDetails(kofi, { ...lab, state: "review" }, { subtitle: "Sounds, stress and rhythm" })).toMatchObject({ subtitle: "Sounds, stress and rhythm" });
  });
});

const draw = async (persona: Persona, edit?: (d: CoursesData) => CoursesData, tab?: "details" | "ways") => {
  const port = sampleStaff(persona);
  const d = await loadCourses(port);
  return renderToStaticMarkup(
    <I18nProvider>
      <Courses port={port} preload={edit === undefined ? d : edit(d)} {...(tab === undefined ? {} : { tab })} />
    </I18nProvider>,
  );
};

describe("E2's screen", () => {
  it("Daniel: the comp's columns and Ways in, locked to the head", async () => {
    const out = await draw("daniel");
    for (const w of ["Courses", "All my courses", "Course", "Kind", "Status", "Price", "Live online", "Live", "€420.00", "Ways in", "Outline", "Certificates", "Export and import", "Price, VAT included", "EUR · VAT 23% included", "Once, or in parts", "Refund rule", "14 days, never below the law", "Frozen at each sale", "Set by the head of school"]) expect(out, w).toContain(w);
    expect(out).not.toContain("New course");
  });
  it("the head: New course, copy, and Ways in to save with its plans", async () => {
    const out = await draw("head");
    for (const w of ["New course", "Copy course Business English Emails", "In membership plans and collections", "Can be opened with a Pick 3 credit", "Work collection", "Save"]) expect(out, w).toContain(w);
  });
  it("Kofi: no Ways in, the note when his edit is back in review", async () => {
    const out = await draw("kofi", (d) => ({ ...d, courses: d.courses.map((c) => ({ ...c, state: "review" })) }), "details");
    expect(out).toContain("Sent back to review after an edit.");
    expect(out).not.toContain("Ways in");
  });
  it("the FernUSG switch only on a German school", async () => {
    expect(await draw("head", undefined, "details")).not.toContain("FernUSG");
    const de = await draw("head", (d) => ({ ...d, settings: { ...d.settings!, country: "DE" } }), "details");
    expect(de).toContain("Distance-learning law (FernUSG)");
    expect(de).toContain("Turn off every way to ask or be marked");
  });
});
