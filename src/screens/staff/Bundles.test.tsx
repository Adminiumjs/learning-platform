/**
 * O1's bundle editor on the sample, as the head: Work English (Business English Emails + Meetings in English, 99),
 * a new bundle, a cut with D59's lowest of the 30 days before, ending one, and who may not.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import { coursesOf, endBundle, ownPrice, saveBundle } from "./Bundles.tsx";
import Programmes, { loadProgrammes } from "./Programmes.tsx";

const t = translator("en-US");
const AT = "2026-10-13T08:20:00.000Z";
const idOf = (d: Awaited<ReturnType<typeof loadProgrammes>>, title: string) => String(d.courses.find((c) => c["title"] === title)!["id"]);

describe("bundles", () => {
  it("Work English: two courses at 59 each, for 99", async () => {
    const d = await loadProgrammes(sampleStaff("head"));
    const work = d.offers.find((o) => o["title"] === "Work English" && o["seats"] !== true)!;
    expect(coursesOf(d, work["id"]).sort()).toEqual([idOf(d, "Business English Emails"), idOf(d, "Meetings in English")].sort());
    expect(coursesOf(d, work["id"]).map((c) => ownPrice(d, c))).toEqual([59, 59]);
  });
  it("a new bundle is a draft with its courses; refused when it saves nothing", async () => {
    const port = sampleStaff("head");
    let d = await loadProgrammes(port);
    const ids = [idOf(d, "Business English Emails"), idOf(d, "Portuguese for Newcomers (A1)")];
    await expect(saveBundle(port, d, null, { title: "Start in Lisbon", courseIds: ids, price: "500" }, AT, t)).rejects.toThrow("must cost less");
    await expect(saveBundle(port, d, null, { title: "Start in Lisbon", courseIds: ids.slice(0, 1), price: "50" }, AT, t)).rejects.toThrow("two courses");
    const row = await saveBundle(port, d, null, { title: "Start in Lisbon", courseIds: ids, price: "129" }, AT, t);
    expect(row).toMatchObject({ title: "Start in Lisbon", bundle: true, state: "draft", price: 129, price_since: AT });
    d = await loadProgrammes(port);
    expect(coursesOf(d, row["id"]).sort()).toEqual([...ids].sort());
    // Never sold: deleting the draft takes its links too.
    expect(await endBundle(port, d.offers.find((o) => o["id"] === row["id"])!, d.offerCourses)).toBeNull();
    d = await loadProgrammes(port);
    expect(d.offers.some((o) => o["id"] === row["id"])).toBe(false);
    expect(coursesOf(d, row["id"])).toEqual([]);
  });
  it("a bundle's kind is its courses': one kind when they share it, mixed when they don't, and moved with them", async () => {
    const port = sampleStaff("head");
    const d = await loadProgrammes(port);
    const recorded = [idOf(d, "Business English Emails"), idOf(d, "Portuguese for Newcomers (A1)")];
    const live = idOf(d, "B1 Evenings — Term 1");
    const make = (over: typeof d, courseIds: string[]) => saveBundle(port, over, null, { title: "Set", courseIds, price: "10" }, AT, t);
    const offer = await make(d, recorded);
    expect(offer["kind"]).toBe("recorded");
    const allLive = { ...d, courses: d.courses.map((c) => ({ ...c, kind: "live_online" })) };
    expect((await make(allLive, recorded))["kind"]).toBe("live_online");
    // A live course joins a recorded bundle: no longer digital content, so its buyer keeps the right to withdraw.
    expect((await saveBundle(port, await loadProgrammes(port), offer, { title: "Set", courseIds: [...recorded, live], price: "10" }, AT, t))["kind"]).toBe("mixed");
  });
  it("a cut keeps the lowest of the 30 days before (D59); ending keeps the row", async () => {
    const port = sampleStaff("head");
    let d = await loadProgrammes(port);
    const work = d.offers.find((o) => o["title"] === "Work English" && o["seats"] !== true)!;
    const after = await saveBundle(port, d, work, { title: "Work English", courseIds: coursesOf(d, work["id"]), price: "89" }, AT, t);
    expect(after).toMatchObject({ price: 89, lowest_30d: 99, price_since: AT });
    d = await loadProgrammes(port);
    const ended = await endBundle(port, d.offers.find((o) => o["id"] === work["id"])!);
    expect(ended!["state"]).toBe("ended");
    expect((await loadProgrammes(port)).offers.some((o) => o["id"] === work["id"])).toBe(true);
  });
  it("the office sees bundles but may not change them", async () => {
    const port = sampleStaff("rui");
    const d = await loadProgrammes(port);
    const work = d.offers.find((o) => o["title"] === "Work English")!;
    await expect(saveBundle(port, d, work, { title: "X", courseIds: coursesOf(d, work["id"]), price: "80" }, AT, t)).rejects.toThrow();
  });
});

describe("the editor's words", () => {
  const draw = async (persona: "head" | "rui", open?: "new" | "work") => {
    const port = sampleStaff(persona);
    staff.set({ port, school: "Tessera Languages" });
    const d = await loadProgrammes(port);
    const work = d.offers.find((o) => o["title"] === "Work English" && o["seats"] !== true)!;
    return renderToStaticMarkup(
      <I18nProvider>
        <Programmes port={port} preload={d} {...(open === undefined ? {} : { bundle: open === "new" ? null : work })} />
      </I18nProvider>,
    );
  };
  it("the head: New bundle and Change; the office: neither", async () => {
    const head = await draw("head");
    for (const s of ["Bundles", "New bundle", "Work English", "Business English Emails + Meetings in English", "Change"]) expect(head).toContain(s);
    const office = await draw("rui");
    expect(office).toContain("Work English");
    expect(office).not.toContain("New bundle");
  });
  it("Work English's dialog: its courses ticked, one by one 118, saves 19", async () => {
    const out = await draw("head", "work");
    for (const s of ["Change the bundle", 'value="Work English"', "Courses (each on sale on its own)", "One by one:", "€118.00", "the bundle saves", "€19.00", "End the bundle"]) expect(out).toContain(s);
  });
});

describe("bundles wait", () => {
  it("a bundle's buyer gets each of its courses through the gate's bundle path (LA1): a paid purchase, through the bundle's courses", async () => {
    const { LESSON_GATE } = await import("../../manifest/gates.ts");
    const through = { column: "offer_id", row: "course_id", through: [{ table: "offer_courses", from: "offer_id", to: "course_id" }] };
    const paid = [{ column: "state", in: ["paid", "part_paid"] }, { column: "paid_at", empty: false }];
    // The learner's, or the buyer's when it names none (bought on the school's pages).
    expect(LESSON_GATE.rows).toContainEqual({ table: "purchases", by: "learner_id", where: [...paid, { column: "learner_id", empty: false }], match: through });
    expect(LESSON_GATE.rows).toContainEqual({ table: "purchases", by: "buyer_id", where: [...paid, { column: "learner_id", empty: true }], match: through });
  });
  it("a bundle is sold online through the purchase door: the purchases payable, with the service's country and fee on its payment (LA16)", async () => {
    const { PAYMENTS } = await import("../../manifest/memberships.ts");
    const purchases = PAYMENTS.payables.find((p) => p.table === "purchases")!;
    expect(purchases.payments).toMatchObject({ table: "payments", link: "purchase_id", country: "country", fee: "fee" });
    expect(purchases.payableWhen).toContainEqual({ column: "pay_open", eq: 1 });
  });
});
