/**
 * O7 Report cards on the sample: Teen B1's term from the gradebook, drafts made and brought up to date, comments,
 * publishing in two steps, the print layout, and Leo's transcript.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import ReportCards, { areasOf, attendanceOf, cardOf, confirmWord, draftFromGradebook, linesOf, loadCards, publish, saveComments, studentsOf, transcriptOf } from "./ReportCards.tsx";

const t = translator("en-US");
const teenB1 = (d: Awaited<ReturnType<typeof loadCards>>) => d.classes.find((c) => c["name"] === "Teen B1")!;

describe("O7's reading", () => {
  it("Teen B1: twelve students, its graded items, attendance from the register", async () => {
    const d = await loadCards(sampleStaff("rui"));
    const cls = teenB1(d);
    expect(studentsOf(d, cls)).toHaveLength(12);
    expect(areasOf(d, cls).map((a) => a["title"])).toEqual(["Speaking 1", "Writing 1", "Test 1 (paper)"]);
    expect(confirmWord(cls)).toBe("TEEN B1");
    const leo = d.people.find((p) => p["name"] === "Leo Santos")!;
    const att = attendanceOf(d, cls, leo["id"]);
    expect(att === null || (att >= 0 && att <= 100)).toBe(true);
  });
  it("Leo's transcript: last year promoted, this year in progress", async () => {
    const d = await loadCards(sampleStaff("rui"));
    const leo = d.people.find((p) => p["name"] === "Leo Santos")!;
    const rows = transcriptOf(d, leo["id"]);
    expect(rows.map((r) => [r.year, r.published])).toEqual([
      ["2025/26 · Teen A2", true],
      ["2026/27 · Teen B1", false],
    ]);
    expect(rows[0]!.average).toBe(14.4);
    expect(rows[0]!.card["outcome"]).toBe("Promoted to Teen B1");
  });
});

describe("O7's writes, as the office", () => {
  it("drafts every student from the gradebook, keeps comments, publishes once the class is typed", async () => {
    const port = sampleStaff("rui");
    let d = await loadCards(port);
    const cls = teenB1(d);
    expect(await draftFromGradebook(port, d, cls, t)).toEqual({ made: 11, updated: 1 });
    d = await loadCards(port);
    const leo = d.people.find((p) => p["name"] === "Leo Santos")!;
    const card = cardOf(d, cls, leo["id"])!;
    expect(linesOf(d, card).map((l) => [l["area"], l["mark"]])).toEqual([
      ["Speaking 1", 15],
      ["Writing 1", 14],
      ["Test 1 (paper)", 16],
    ]);
    const speaking = linesOf(d, card)[0]!;
    await saveComments(port, d, card, { comment: "A good start.", outcome: "", lines: { [String(speaking["id"])]: "Clear and confident." } });
    d = await loadCards(port);
    expect(await draftFromGradebook(port, d, cls, t)).toEqual({ made: 0, updated: 12 });
    d = await loadCards(port);
    expect(linesOf(d, cardOf(d, cls, leo["id"])!)[0]!["comment"]).toBe("Clear and confident.");
    await expect(publish(port, d, cls, "teen b2", t)).rejects.toThrow("TEEN B1");
    expect(await publish(port, d, cls, "teen b1", t)).toBe(12);
    d = await loadCards(port);
    expect(cardOf(d, cls, leo["id"])!["state"]).toBe("published");
    expect((await draftFromGradebook(port, d, cls, t)).made).toBe(0);
  });
  it("finance may not draft", async () => {
    const port = sampleStaff("beatriz");
    const d = await loadCards(port);
    await expect(draftFromGradebook(port, d, teenB1(d), t)).rejects.toThrow();
  });
});

describe("O7 board", () => {
  it("draws the comp", async () => {
    const port = sampleStaff("rui");
    staff.set({ port, school: "Tessera Languages" });
    const out = renderToStaticMarkup(
      <I18nProvider>
        <ReportCards port={port} preload={await loadCards(port)} />
      </I18nProvider>,
    );
    for (const s of ["Term 1 2026/27 · Teen B1", "Draft", "Marks from the gradebook, a comment per subject, attendance.", "Fri 18 Dec", "Speaking", "Writing", "Leo Santos", "Draft from the gradebook", "Publish to students and guardians…", "Transcripts"]) expect(out).toContain(s);
    for (const s of ["Print layout", "A4", "Tessera Languages", "Report card", "2025/26 · Term 3 · Teen A2", "Teen A2", "Scale 0–20 · pass 10", "Speaks with confidence in pairs.", "15 / 20", "96%", "Promoted to Teen B1", "Marta Ferreira", "Published"]) expect(out).toContain(s);
  });
});
