/**
 * O8'S FIGURES ON THE SAMPLE, AT THE COMPS' MOMENT (Tue 13 Oct 2026, 09:20 Lisbon).
 *
 * `figuresFromRows` is the reference the widget queries are held to on a built Adminium (`reports.contract.test.ts`).
 * Here it runs on the sample as the database holds it, against the comp's figures (`build/p4.mjs:70–84`). Where they
 * differ, the sample lacks the rows the comp counted, and the difference is DT16-2 (`workplan/92-t16/1-o8.md`):
 *   - sales: the comp adds membership periods and the Harbourline invoice; the sample has neither (LA28, invoices);
 *   - "Paid once or in parts" 29, "Company seats" 1: the comp counted rosters by hand (DP92-6: 26 and 7); the engine
 *     counts the enrolments the sample holds.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { buildSample } from "../data/sample.ts";
import { resolveSample, type ManifestTables } from "../data/sample-sql.ts";
import { figuresFromRows, foldAnswers, reportQueries, small, WAY_ROWS, type ReportScope } from "./o8.ts";

const manifest = JSON.parse(readFileSync(new URL("../../manifest.json", import.meta.url), "utf8")) as ManifestTables;
const rows = resolveSample(buildSample(), manifest);
const ZONE = "Europe/Lisbon";
const dayOf = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(s));
};
const idOf = (ref: string, column: string, value: string) => Number(rows[ref]!.find((r) => r[column] === value)!["id"]);
const term1 = rows["terms"]!.find((t) => t["name"] === "Term 1" && t["school_year"] === "2026/27")!;

const B1 = idOf("classes", "name", "B1 Evenings");
const TEEN_B1 = idOf("classes", "name", "Teen B1");
const courseOf = (classId: number) => Number(rows["classes"]!.find((c) => Number(c["id"]) === classId)!["course_id"]);

const scope: ReportScope = {
  connectionId: "c1",
  table: (ref) => `learning_platform_${ref}`,
  money: { from: "2026-09-01", to: "2026-10-13" },
  term: { from: String(term1["starts_on"]), to: String(term1["ends_on"]) },
  attendanceClass: B1,
  results: [
    { classId: B1, courseId: courseOf(B1), passMark: 60 },
    { classId: TEEN_B1, courseId: courseOf(TEEN_B1), passMark: 10 },
  ],
};
const figures = figuresFromRows(scope, rows, dayOf);
const sessionN = (id: string) => Number(rows["sessions"]!.find((s) => String(s["id"]) === id)!["n"]);

describe("O8 on the sample", () => {
  it("asks over Term 1 of 2026/27 and the school year so far", () => {
    expect(scope.term).toEqual({ from: "2026-09-14", to: "2026-12-18" });
  });

  it("refunds: three, €485.70 (the comp's figure)", () => {
    expect(figures.refunds).toEqual({ amount: 485.7, count: 3 });
  });

  it("attendance, B1 Evenings sessions 1–8: the comp's 93% six times, then 100% twice", () => {
    const bySession = Object.entries(figures.attendance).map(([id, share]) => [sessionN(id), share] as const).sort((a, b) => a[0] - b[0]);
    expect(bySession).toEqual([[1, 93], [2, 93], [3, 93], [4, 93], [5, 93], [6, 93], [7, 100], [8, 100]]);
  });

  it("results by class: B1 Evenings 5 passing of 6 marked; Teen B1 5 of 5 (the comp's figures)", () => {
    expect(figures.results).toEqual({ [String(B1)]: { passing: 5, marked: 6 }, [String(TEEN_B1)]: { passing: 5, marked: 5 } });
  });

  it("completion of recorded courses this term: fewer than 5", () => {
    expect(small(figures.completion)).toEqual({ fewer: 5 });
  });

  it("enrolments by way in: office 22, membership 4, free 1 as drawn; paid 29 and seats 1 from the sample (DT16-2)", () => {
    expect(figures.ways).toEqual({ office: 22, paid: 29, seats: 1, membership: 4, free: 1 });
    expect(small(figures.ways["seats"]!)).toEqual({ fewer: 5 });
  });

  it("sales, 1 Sep – 13 Oct: €1,609.00 of the app's payments (the comp's €2,749.00 adds memberships and an invoice: DT16-2)", () => {
    expect(figures.sales).toBe(1609);
  });
});

describe("the cards", () => {
  const queries = reportQueries(scope);

  it("ask one query per card and one per class in Results", () => {
    expect(Object.keys(queries).sort()).toEqual(["attendance", "completion", "refunds", `results:${String(B1)}`, `results:${String(TEEN_B1)}`, "sales", "ways"].sort());
    for (const q of Object.values(queries)) expect((q["source"] as { name: string }).name).toMatch(/^learning_platform_[a-z_]+$/);
  });

  it("fold answers shaped as Adminium sends them into the same figures", () => {
    // Answers built from the rows in the shapes `apps/server/src/widget-data/shapers.ts` returns.
    const enrol = rows["enrolments"]!.filter((e) => String(e["starts_at"]).slice(0, 10) <= scope.term.to);
    const wayCounts = new Map<string, number>();
    for (const e of enrol) if (e["ends_at"] === null || dayOf(e["ends_at"])! >= scope.term.from) wayCounts.set(String(e["way"]), (wayCounts.get(String(e["way"])) ?? 0) + 1);
    const att = rows["attendance"]!.filter((a) => Number(a["class_id"]) === B1);
    const sessions = [...new Set(att.map((a) => String(a["session_id"])))];
    const marks = [...new Set(att.map((a) => String(a["mark"])))];
    const averages = (courseId: number) => {
      const by = new Map<string, number[]>();
      for (const g of rows["grades"]!.filter((x) => Number(x["course_id"]) === courseId)) by.set(String(g["person_id"]), [...(by.get(String(g["person_id"])) ?? []), Number(g["mark"])]);
      return { items: [...by].map(([key, m]) => ({ key, value: m.reduce((a, b) => a + b, 0) / m.length })) };
    };
    const recorded = new Set(rows["courses"]!.filter((c) => c["kind"] === "recorded").map((c) => Number(c["id"])));
    const done = rows["enrolments"]!.filter((e) => e["completed_at"] !== null && dayOf(e["completed_at"])! >= scope.term.from && dayOf(e["completed_at"])! <= scope.term.to);
    const answers = {
      sales: { value: figures.sales },
      refunds: { items: [{ key: "EUR", value: figures.refunds.amount, values: { refunded: figures.refunds.amount, refunds: figures.refunds.count } }] },
      completion: { items: [...new Set(done.map((e) => Number(e["course_id"])))].map((c) => ({ key: String(c), value: done.filter((e) => Number(e["course_id"]) === c).length })) },
      ways: { items: [...wayCounts].map(([key, value]) => ({ key, value })) },
      attendance: { rowKeys: sessions, colKeys: marks, cells: sessions.map((s) => marks.map((m) => att.filter((a) => String(a["session_id"]) === s && a["mark"] === m).length || null)) },
      [`results:${String(B1)}`]: averages(courseOf(B1)),
      [`results:${String(TEEN_B1)}`]: averages(courseOf(TEEN_B1)),
    };
    expect(foldAnswers(scope, answers, recorded)).toEqual(figures);
  });

  it("draw the comp's five ways first, in its order, and the others only when the term has one", () => {
    expect(WAY_ROWS.filter((r) => r.drawn).map((r) => r.label)).toEqual(["Enrolled by the office", "Paid once or in parts", "Company seats", "Membership", "Free with sign-up"]);
    const every = new Set(WAY_ROWS.flatMap((r) => r.ways));
    const ways = (JSON.parse(readFileSync(new URL("../../manifest.json", import.meta.url), "utf8")) as { requiredSchema: { tables: { ref: string; columns: { ref: string; enum?: string[] }[] }[] } }).requiredSchema.tables
      .find((t) => t.ref === "enrolments")!.columns.find((c) => c.ref === "way")!.enum!;
    expect([...every].sort()).toEqual([...ways].sort());
  });

  it("write a group under five as 'fewer than 5'", () => {
    expect([0, 1, 4, 5, 26].map(small)).toEqual([{ fewer: 5 }, { fewer: 5 }, { fewer: 5 }, { n: 5 }, { n: 26 }]);
  });
});
