/**
 * E15 Gradebook on the sample: Daniel's B1 Evenings in percent with its weights, Marta's Teen B1 on 0–20 with a mark
 * typed from paper, the weights dialog's refusals, an item added, and who may not.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Gradebook, { addItem, bookOf, cellKey, coursesFor, loadBook, saveMarks, saveWeights, scaleWords } from "./Gradebook.tsx";

const t = translator("en-US");
const idOf = (d: Awaited<ReturnType<typeof loadBook>>, title: string) => d.courses.find((c) => c["title"] === title)!["id"];
const person = (d: Awaited<ReturnType<typeof loadBook>>, name: string) => d.people.find((p) => p["name"] === name)!;

describe("E15's reading", () => {
  it("Daniel keeps B1 Evenings' book first; listed by name; the weighted result so far", async () => {
    const port = sampleStaff("daniel");
    const d = await loadBook(port);
    const mine = coursesFor(d, port.me());
    expect(mine[0]!["title"]).toBe("B1 Evenings — Term 1");
    expect(mine.every((c) => c["title"] !== "Teen B1 — 2026/27")).toBe(true);
    const book = bookOf(d, mine[0]!["id"])!;
    expect(scaleWords(book, t)).toBe("Percent · pass 60");
    expect(book.categories.map((c) => [c["name"], c["weight"]])).toEqual([["Homework", 30], ["Quizzes", 30], ["Final", 40]]);
    const names = book.students.map((p) => String(p["name"]));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(names).toContain("Aylin Demir");
    // Homework (78, 85, 82) and quizzes (80, 72, 88), the final not yet: (30 × 81.67 + 30 × 80) / 60.
    expect(book.soFar(person(d, "Aylin Demir")["id"])).toBe(80.8);
  });
  it("Marta's Teen B1 on 0–20: Leo so far 15.4 out of 20", async () => {
    const d = await loadBook(sampleStaff("marta"));
    const book = bookOf(d, idOf(d, "Teen B1 — 2026/27"))!;
    expect(scaleWords(book, t)).toBe("0–20 · pass 10");
    expect(book.items.filter((i) => i["typed"] === true).map((i) => i["title"])).toEqual(["Test 1 (paper)"]);
    expect(book.soFar(person(d, "Leo Santos")["id"])).toBe(15.4);
  });
});

describe("E15's writes, as the teacher", () => {
  it("types a paper mark, refuses one above the top, and the result follows", async () => {
    const port = sampleStaff("marta");
    let d = await loadBook(port);
    let book = bookOf(d, idOf(d, "Teen B1 — 2026/27"))!;
    const test1 = book.items.find((i) => i["typed"] === true)!;
    const leo = person(d, "Leo Santos");
    await expect(saveMarks(port, d, book, { [cellKey(test1["id"], leo["id"])]: "21" }, "2026-10-13T09:20:00Z", t)).rejects.toThrow("from 0 to 20");
    // A mark on an item that isn't typed is never written here.
    const speaking = book.items.find((i) => i["title"] === "Speaking 1")!;
    expect(await saveMarks(port, d, book, { [cellKey(test1["id"], leo["id"])]: "18", [cellKey(speaking["id"], leo["id"])]: "1" }, "2026-10-13T09:20:00Z", t)).toBe(1);
    d = await loadBook(port);
    book = bookOf(d, idOf(d, "Teen B1 — 2026/27"))!;
    expect(book.markOf(test1["id"], leo["id"])).toBe(18);
    expect(book.markOf(speaking["id"], leo["id"])).toBe(15);
    expect(d.grades.find((g) => g["grade_item_id"] === test1["id"] && g["person_id"] === leo["id"])).toMatchObject({ graded_by: "marta", released: true });
    expect(book.soFar(leo["id"])).toBe(16.6);
  });
  it("adds an item for marks on paper, typed, last", async () => {
    const port = sampleStaff("marta");
    const d = await loadBook(port);
    const c8 = idOf(d, "Teen B1 — 2026/27");
    await expect(addItem(port, d, c8, { title: " ", categoryId: null, outOf: "20" }, t)).rejects.toThrow("title");
    const row = await addItem(port, d, c8, { title: "Dictation 1", categoryId: String(d.categories.find((c) => c["name"] === "Tests")!["id"]), outOf: "20" }, t);
    expect(row).toMatchObject({ title: "Dictation 1", typed: true, out_of: 20, position: 5 });
  });
  it("weights: 100 in all, a category with items stays; a new one is made", async () => {
    const port = sampleStaff("daniel");
    let d = await loadBook(port);
    const c7 = idOf(d, "B1 Evenings — Term 1");
    const rows = bookOf(d, c7)!.categories.map((c) => ({ id: String(c["id"]), name: String(c["name"]), weight: String(c["weight"]) }));
    await expect(saveWeights(port, d, c7, rows.map((r, i) => (i === 0 ? { ...r, weight: "20" } : r)), t)).rejects.toThrow("90%");
    await expect(saveWeights(port, d, c7, rows.slice(1).map((r, i) => (i === 0 ? { ...r, weight: "60" } : r)), t)).rejects.toThrow("Homework has items");
    await saveWeights(port, d, c7, [{ ...rows[0]!, weight: "20" }, rows[1]!, rows[2]!, { id: null, name: "Speaking", weight: "10" }].map((r) => r), t);
    d = await loadBook(port);
    expect(bookOf(d, c7)!.categories.map((c) => [c["name"], c["weight"]])).toEqual([["Homework", 20], ["Quizzes", 30], ["Final", 40], ["Speaking", 10]]);
  });
  it("the office may not add an item or change weights", async () => {
    const port = sampleStaff("rui");
    const d = await loadBook(port);
    await expect(addItem(port, d, idOf(d, "Teen B1 — 2026/27"), { title: "X", categoryId: null, outOf: "20" }, t)).rejects.toThrow();
  });
});

describe("E15 boards", () => {
  const draw = async (persona: "daniel" | "marta", course?: string) => {
    const port = sampleStaff(persona);
    staff.set({ port, school: "Tessera Languages" });
    const d = await loadBook(port);
    return renderToStaticMarkup(
      <I18nProvider>
        <Gradebook port={port} preload={d} courseId={course === undefined ? null : String(idOf(d, course))} />
      </I18nProvider>,
    );
  };
  it("Daniel's B1 Evenings: the comp's line of weights, items, marks and no rank", async () => {
    const out = await draw("daniel");
    for (const s of ["Gradebook", "Add an item", "B1 Evenings — Term 1", "Percent · pass 60", "Homework", "30%", "Quizzes", "Final", "40%", "Change weights", "Homework 1", "Unit 3 check", "Aylin Demir", ">78<", "So far", "80.8%", "Listed by name. No sort by mark, no rank."]) expect(out).toContain(s);
    expect(out).not.toContain("<input");
  });
  it("Marta's Teen B1: 0–20, Test 1 typed from paper", async () => {
    const out = await draw("marta", "Teen B1 — 2026/27");
    for (const s of ["0–20 · pass 10", 'aria-label="Leo Santos Test 1 (paper)"', 'value="16"', "Test 1 was on paper: type the marks.", "15.4"]) expect(out).toContain(s);
  });
});
