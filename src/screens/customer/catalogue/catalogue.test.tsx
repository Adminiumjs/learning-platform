import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { mdSections } from "../../../components/Md.tsx";
import { catalogueOf } from "../../../data/catalogue.ts";
import { sampleCatalogueRows, sampleExtras, sampleRows } from "../../../data/sampleSource.ts";
import { schoolOf } from "../../../data/schoolRow.ts";
import { dayOf, money } from "../../../i18n/format.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import Compare from "./Compare.tsx";
import CoursePage from "./CoursePage.tsx";
import Courses, { filterCourses } from "./Courses.tsx";
import Programmes, { termsFrom } from "./Programmes.tsx";

const rows = sampleRows();
const cat = catalogueOf(sampleCatalogueRows(rows), sampleExtras(rows));
const school = schoolOf(rows["settings"]![0]!);
const course = (title: string) => cat.courses.find((c) => c.title === title)!;
const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);

describe("S1 filters", () => {
  const all = cat.courses;
  it("by kind, free, language and level, and by words in the title", () => {
    expect(filterCourses(all, { kind: "free", subject: "", level: "", query: "" }).map((c) => c.title)).toEqual(["Café Portuguese", "Spanish Starter"]);
    expect(filterCourses(all, { kind: "live_online", subject: "", level: "", query: "" }).map((c) => c.title)).toEqual(["B1 Evenings — Term 1"]);
    expect(filterCourses(all, { kind: "all", subject: "German", level: "", query: "" })).toHaveLength(1);
    expect(filterCourses(all, { kind: "all", subject: "", level: "", query: "  MEETINGS " }).map((c) => c.title)).toEqual(["Meetings in English"]);
  });
  it("a course both recorded and live: under Recorded and under its own filter, which is drawn only when there is one", () => {
    const mixed = { ...cat, courses: cat.courses.map((c) => (c.title === "Meetings in English" ? { ...c, kind: "mixed" as const } : c)) };
    const titles = (kind: "recorded" | "mixed" | "live_online") => filterCourses(mixed.courses, { kind, subject: "", level: "", query: "" }).map((c) => c.title);
    expect(titles("mixed")).toEqual(["Meetings in English"]);
    expect(titles("recorded")).toContain("Meetings in English");
    expect(titles("live_online")).not.toContain("Meetings in English");
    const draw = (c: typeof cat) => html(<Courses cat={c} school={school} held={new Set()} query="" onQuery={nop} onOpen={nop} />);
    // The filter and the card's chip.
    expect(draw(mixed).match(/Recorded and live/g)).toHaveLength(2);
    expect(draw(cat)).not.toContain("Recorded and live");
  });
  it("draws the count and the cards", () => {
    const out = html(<Courses cat={cat} school={school} held={new Set()} query="" onQuery={nop} onOpen={nop} />);
    expect(out).toContain(">8</bdi> courses");
    expect(out).toContain("Learn with Tessera Languages");
    expect(out).not.toContain("Teen B1");
  });
});

describe("S2 course page", () => {
  const page = (title: string, outline: Parameters<typeof CoursePage>[0]["outline"]) =>
    html(<CoursePage cat={cat} school={school} course={course(title)} signedIn={false} holding={undefined} saved={false} outline={outline} onSave={nop} onCompare={nop} />);
  it("draws the ways cheapest first, and the description's sections as cards", () => {
    const out = page("Business English Emails", { status: "ready", value: [{ id: "m", title: "Writing clear subject lines", lessons: [] }] });
    const order = ["Pick 3 membership", "Work collection", "Buy it", "Work English bundle"].map((t) => out.indexOf(t));
    expect(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1]!))).toBe(true);
    expect(out).toContain("What you&#x27;ll learn");
    expect(out).toContain("Writing clear subject lines");
    expect(out).toContain("Prices include VAT 23%.");
  });
  it("leaves the outline out when its door waits (LA24), and draws no button whose screen is not built", () => {
    const out = page("Business English Emails", { status: "waiting", waits: ["LA24"] });
    expect(out).not.toContain("Outline");
    expect(out).not.toContain(">Choose<");
  });
  it("a cut price shows the lowest of the 30 days before, struck through, for 30 days (D59)", () => {
    const cut = { ...cat, offers: cat.offers.map((o) => (o.title === "Work English" && !o.seats ? { ...o, price: 89, lowest30: 99, priceSince: "2026-10-01T09:00:00.000Z" } : o)) };
    const draw = (now: string) => html(<CoursePage cat={cut} school={school} course={course("Business English Emails")} signedIn={false} holding={undefined} saved={false} outline={{ status: "ready", value: [] }} onSave={nop} onCompare={nop} now={now} />);
    expect(draw("2026-10-13T09:20:00.000Z")).toMatch(/Lowest in the 30 days before: <s>.*99/);
    expect(draw("2026-11-02T09:20:00.000Z")).not.toContain("Lowest in the 30 days before");
  });
  it("an open course starts with no sign-in only once its lesson screen exists", () => {
    const out = page("Café Portuguese", { status: "ready", value: [] });
    expect(out).toContain("Sign in only if you want your progress kept.");
    expect(out).not.toContain("Start now");
  });
});

describe("S18 and S3", () => {
  it("compares four ways on four rows", () => {
    const out = html(<Compare cat={cat} school={school} course={course("Business English Emails")} onBack={nop} />);
    expect(out.match(/<th scope="col">/g)).toHaveLength(5);
    expect(out.match(/<th scope="row">/g)).toHaveLength(4);
    expect(out).toContain("Both close; progress kept");
  });
  it("lists the term on now and the ones after it", () => {
    const terms = [
      { id: "a", name: "Term 3", schoolYear: null, startsOn: "2026-04-13", endsOn: "2026-07-10" },
      { id: "b", name: "Term 1", schoolYear: null, startsOn: "2026-09-14", endsOn: "2026-12-18" },
      { id: "c", name: "Term 2", schoolYear: null, startsOn: "2027-01-04", endsOn: "2027-03-26" },
    ];
    expect(termsFrom(terms, "2026-10-13").map((t) => t.name)).toEqual(["Term 1", "Term 2"]);
  });
  it("draws Apply for the next term, and a school's years with no buy button", () => {
    const out = html(<Programmes cat={cat} school={school} today="2026-10-13" signedIn={false} applications={[]} onApply={nop} onOpenCourse={nop} />);
    expect(out).toContain("Apply for Term 2");
    expect(out).toContain("Teen A2");
    expect(out).toContain("No buy button: ask the office.");
  });
});

describe("words and figures", () => {
  it("writes days and money as the comps do", () => {
    expect(dayOf("en-US", "2026-09-14")).toBe("Mon 14 Sep");
    expect(money("en-US", "EUR", 420)).toBe("€420.00");
  });
  it("splits a description into sections, lists and paragraphs, and shows no markup", () => {
    expect(mdSections("Intro **bold**\n\n## Learn\n- one\n- [two](https://x.example)\n\nAfter")).toEqual([
      { title: null, blocks: [{ kind: "p", text: "Intro bold" }] },
      { title: "Learn", blocks: [{ kind: "ul", items: ["one", "two"] }, { kind: "p", text: "After" }] },
    ]);
    expect(mdSections(null)).toEqual([]);
  });
});
