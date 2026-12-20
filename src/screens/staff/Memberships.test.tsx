/**
 * O10 Memberships on the sample, as Beatriz (finance): the comps' members (LA28), Tom's failure and what it closed,
 * plans with their current members, a plan saved with its collection, a price moved, and the board.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Memberships, { closedCourses, currentCount, failures, loadMemberships, memberName, movePrice, savePlan } from "./Memberships.tsx";

const t = translator("en-US");

describe("O10's reading", () => {
  it("draws the comps' five members, Tom lapsed with Meetings in English closed", async () => {
    const d = await loadMemberships(sampleStaff("beatriz"));
    expect(d.members.map((m) => memberName(d, m))).toEqual(["Aylin Demir", "Priyanka Rao", "Tom Becker", "Rafael Gomes", "Mei Lin"]);
    const [tom] = failures(d);
    expect(memberName(d, tom!)).toBe("Tom Becker");
    expect(closedCourses(d, tom!)).toEqual(["Meetings in English"]);
  });
  it("counts each plan's current members", async () => {
    const d = await loadMemberships(sampleStaff("beatriz"));
    expect(d.plans.map((p) => [p["name"], currentCount(d, p["id"])])).toEqual([
      ["Library", 3],
      ["Work collection", 0],
      ["Pick 3", 1],
      // A course sold in parts is a plan of its own (D36), with no member in the sample's comps.
      ["B1 Evenings — Term 1 in 3 parts", 0],
    ]);
  });
});

describe("O10's writes, as finance", () => {
  it("saves a collection plan with its courses, then takes one off", async () => {
    const port = sampleStaff("beatriz");
    const d = await loadMemberships(port);
    const ids = d.courses.filter((c) => c["kind"] === "recorded").slice(0, 2).map((c) => String(c["id"]));
    await expect(savePlan(port, d, null, { name: "Starter", price: "9", covers: "collection", credits: "", description: "", courses: [] }, t)).rejects.toThrow("Pick the collection’s courses.");
    const row = await savePlan(port, d, null, { name: "Starter", price: "9", covers: "collection", credits: "", description: "Two courses", courses: ids }, t);
    expect(row).toMatchObject({ name: "Starter", price: 9, covers: "collection", period: "month" });
    const d2 = await loadMemberships(port);
    expect(d2.planCourses.filter((pc) => pc["plan_id"] === row["id"])).toHaveLength(2);
    await savePlan(port, d2, row, { name: "Starter", price: "9", covers: "collection", credits: "", description: "One course", courses: [ids[0]!] }, t);
    expect((await loadMemberships(port)).planCourses.filter((pc) => pc["plan_id"] === row["id"])).toHaveLength(1);
  });
  it("moves a plan's price; the sample's members wait for Adminium's desk", async () => {
    const port = sampleStaff("beatriz");
    const d = await loadMemberships(port);
    const library = d.plans.find((p) => p["name"] === "Library")!;
    await expect(movePrice(port, d, library, "19", t)).rejects.toThrow("That is the price already.");
    expect(await movePrice(port, d, library, "21", t)).toEqual({ moved: 0, left: 3 });
    expect((await port.rows("membership_plans")).find((p) => p["id"] === library["id"])).toMatchObject({ price: 21 });
  });
  it("the office may not touch plans", async () => {
    const d = await loadMemberships(sampleStaff("beatriz"));
    await expect(movePrice(sampleStaff("rui"), d, d.plans[0]!, "25", t)).rejects.toThrow();
  });
});

describe("O10 board", () => {
  it("draws the comp", async () => {
    const port = sampleStaff("beatriz");
    staff.set({ port, school: "Tessera Languages" });
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Memberships port={port} preload={await loadMemberships(port)} />
      </I18nProvider>,
    );
    for (const s of ["All plans", "Members", "Member", "Plan", "Status", "Paid through", "Aylin Demir", "Pick 3", "Current", "Lapsed Wed 30 Sep", "Sat 31 Oct", "Failures"]) expect(out).toContain(s);
    expect(out).toContain('Tom Becker · payment failed <span class="m">Wed 30 Sep</span> · lapsed; Meetings in English closed, progress kept.');
    for (const s of ["Plans and collections", "Library", "€19.00", "Work collection", "Business English Emails and Meetings in English", "credits a month", "Move a price…"]) expect(out).toContain(s);
  });
});
