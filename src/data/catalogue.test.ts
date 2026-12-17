import { describe, expect, it } from "vitest";

import { cardPrice, catalogueOf, isYearCourse, listedCourses, waysInto } from "./catalogue.ts";
import { sampleCatalogueRows, sampleExtras, sampleRows, sampleSource } from "./sampleSource.ts";

const rows = sampleRows();
const cat = catalogueOf(sampleCatalogueRows(rows), sampleExtras(rows));
const course = (title: string) => cat.courses.find((c) => c.title === title)!;

describe("the catalogue, as the sample holds it", () => {
  it("lists the comps' eight courses on S1, in order; the school years' two are S3's only", () => {
    expect(listedCourses(cat).map((c) => c.title)).toEqual([
      "Portuguese for Newcomers (A1)",
      "Business English Emails",
      "Meetings in English",
      "Pronunciation Lab: English sounds",
      "Café Portuguese",
      "Spanish Starter",
      "B1 Evenings — Term 1",
      "German A2 Intensive",
    ]);
    expect(isYearCourse(cat, course("Teen B1 — 2026/27").id)).toBe(true);
  });
  it("prices a card: free, an amount in parts, or ask the school", () => {
    expect(cardPrice(cat, course("Café Portuguese"))).toEqual({ kind: "free" });
    expect(cardPrice(cat, course("Spanish Starter"))).toEqual({ kind: "free" });
    expect(cardPrice(cat, course("B1 Evenings — Term 1"))).toEqual({ kind: "price", price: 420, parts: { n: 3, each: 140 } });
    expect(cardPrice(cat, course("Teen B1 — 2026/27"))).toEqual({ kind: "ask" });
  });
  it("says who teaches and how many lessons, where the sample can (LA24)", () => {
    expect(course("B1 Evenings — Term 1").teachers).toEqual(["Daniel Okafor", "Sofia Brandão"]);
    expect(course("Business English Emails").lessons).toBe(12);
  });
  it("orders the ways into a course cheapest first, as S2 draws them: credit, collection, buy, bundle", () => {
    const ways = waysInto(cat, course("Business English Emails"));
    expect(ways.map((w) => w.kind)).toEqual(["credit", "plan", "buy", "bundle"]);
    expect(ways.map((w) => ("plan" in w ? w.plan.name : w.offer.price))).toEqual(["Pick 3", "Work collection", 59, 99]);
  });
  it("never offers a company's seats as a learner's way in", () => {
    for (const c of cat.courses) for (const w of waysInto(cat, c)) if ("offer" in w) expect(w.offer.seats).toBe(false);
  });
  it("gives a school its years in order, each with its course", () => {
    const teen = cat.programmes.find((p) => p.kind === "years")!;
    expect(teen.years.map((y) => y.name)).toEqual(["Teen A2", "Teen B1", "Teen B2"]);
    expect(teen.courses.map((c) => c.yearLevelId !== null)).toEqual([true, true]);
  });
  it("lists only what the public entries would: published courses, offers on sale, running programmes", () => {
    const bare = catalogueOf({ ...sampleCatalogueRows(rows), courses: [] });
    expect(bare.offers).toEqual([]);
    expect(bare.programmes.every((p) => p.courses.length === 0)).toBe(true);
  });
});

describe("the sample's learner rows", () => {
  const aylin = () => sampleSource({ as: "aylin.demir@example.com" });
  it("reads Aylin's saved courses, newest first (S17)", async () => {
    const saved = await aylin().saved();
    expect(saved.map((id) => cat.courses.find((c) => c.id === id)!.title)).toEqual(["Meetings in English", "German A2 Intensive", "B1 Evenings — Term 1"]);
  });
  it("saves and unsaves within a visit", async () => {
    const port = aylin();
    const emails = course("Business English Emails").id;
    await port.setSaved(emails, true);
    expect((await port.saved())[0]).toBe(emails);
    await port.setSaved(emails, false);
    expect(await port.saved()).not.toContain(emails);
  });
  it("reads her enrolments: Business English Emails through a credit, 3 of 12", async () => {
    const h = (await aylin().holdings()).find((x) => x.courseId === course("Business English Emails").id);
    expect(h).toMatchObject({ way: "credit", lessonsDone: 3, lessonsOf: 12 });
  });
  it("reads the comps' outline of Business English Emails", async () => {
    const outline = await aylin().outline(course("Business English Emails").id);
    expect(outline.map((m) => [m.title, m.lessons.length])).toEqual([
      ["Writing clear subject lines", 3],
      ["Requests and replies", 4],
      ["Complaints and apologies", 5],
    ]);
  });
  it("a visitor holds and saved nothing", async () => {
    const port = sampleSource();
    expect(await port.saved()).toEqual([]);
    expect(await port.holdings()).toEqual([]);
    await expect(port.setSaved("1", true)).rejects.toThrow();
  });
});
