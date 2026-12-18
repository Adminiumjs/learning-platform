/**
 * O8 REPORTS: the figures the head, the office and finance read (plan 92 §5 O8, comp `P4-O8`, `build/p4.mjs:70–84`),
 * asked of Adminium's own widget queries (plan 89's boards, `POST /api/v1/widget-data/batch`). Counts and shares only:
 * no student is ranked (D6), and a group under five is written "fewer than 5" (CD203).
 *
 * Each card is a query descriptor and a fold of its answer into the figure the screen draws. `figuresFromRows` works
 * the same figures out of the rows themselves: the unit test runs it on the sample, the contract test on the rows a
 * built Adminium holds, and both hold the queries to it.
 *
 * Who may ask: every role that has Reports in its menu (office, finance, head; the owner) reads every table these
 * cards count, row by row (`roles.ts`). So "fewer than 5" is how the screen writes a small group, not a guard on the
 * data: the reader could open the rows. Adminium needs no small-group rule for this screen (the ask was LA30; not
 * filed). It would, the day a role saw these figures without reading the rows behind them.
 *
 * Not here yet: "Fees outstanding" reads the Invoices add-on's invoices, which the app's sample doesn't carry (T13
 * slice 5); it waits on `invoices` (`STAFF_DOORS`).
 */

export type Descriptor = Record<string, unknown>;

/** What the cards are asked over: the picked term, the money's span, the classes shown. */
export interface ReportScope {
  connectionId: string;
  /** A table's manifest ref → the name Adminium gives it (`learning_platform_<ref>`). */
  table: (ref: string) => string;
  /** The money cards' span, venue days `YYYY-MM-DD`: the school year so far (the comp's "1 Sep – 13 Oct"). */
  money: { from: string; to: string };
  /** The picked term's first and last day (`terms.starts_on`, `ends_on`). */
  term: { from: string; to: string };
  /** The class whose sessions the attendance card draws (the comp: B1 Evenings, sessions 1–8). */
  attendanceClass: number;
  /** Each class in "Results by class": its course (grades carry the course) and its scale's pass mark. */
  results: { classId: number; courseId: number; passMark: number }[];
}

/** The rows of "Enrolments by way in", in the comp's order, and the ways each counts (`enrolments.way`). */
export const WAY_ROWS: { key: string; label: string; ways: string[]; drawn: boolean }[] = [
  { key: "office", label: "Enrolled by the office", ways: ["office"], drawn: true },
  { key: "paid", label: "Paid once or in parts", ways: ["paid", "parts"], drawn: true },
  { key: "seats", label: "Company seats", ways: ["seat"], drawn: true },
  { key: "membership", label: "Membership", ways: ["membership", "credit"], drawn: true },
  { key: "free", label: "Free with sign-up", ways: ["free"], drawn: true },
  // Ways the comp doesn't draw (DT16-3): a row in the same pattern, only when the term has one.
  { key: "bundle", label: "In a bundle", ways: ["bundle"], drawn: false },
  { key: "programme", label: "In a programme", ways: ["programme"], drawn: false },
  { key: "import", label: "Imported", ways: ["import"], drawn: false },
];

/** Attendance counts a session's present, late and excused marks; only "absent" is missing (the comp's rule). */
export const ATTENDED = ["present", "late", "excused"];

/** A group's size as the screen writes it: a number from five up, "fewer than 5" below (CD203). */
export function small(n: number): { n: number } | { fewer: 5 } {
  return n < 5 ? { fewer: 5 } : { n };
}

// ── the queries ─────────────────────────────────────────────────────────────

const on = (scope: ReportScope, ref: string, rest: Descriptor): Descriptor => ({
  kind: "table-query",
  connectionId: scope.connectionId,
  source: { name: scope.table(ref), type: "table" },
  ...rest,
});
const from = (column: string, day: string) => ({ column, op: "gte", day });
const until = (column: string, day: string) => ({ column, op: "lte", day });
const eq = (column: string, value: unknown) => ({ column, op: "eq", value });

/**
 * Every card's descriptor, by the id the screen and the folds use: those of the tables the signed-in role reads
 * (`reads`). Finance reads no attendance and no grades (T19b A8), so its O8 has neither card.
 */
export function reportQueries(scope: ReportScope, reads: (ref: string) => boolean = () => true): Record<string, Descriptor> {
  const money = (column: string) => [from(column, scope.money.from), until(column, scope.money.to)];
  const out: Record<string, Descriptor> = {
    // Sales: what was paid in the span, VAT included (the payments as the payment provider or the office recorded them).
    sales: on(scope, "payments", { shape: "metric+delta", aggregations: [{ fn: "sum", column: "amount", alias: "sales" }], filters: money("paid_at") }),
    // Refunds: what went back on the span's payments, and on how many.
    refunds: on(scope, "payments", {
      shape: "categorical",
      aggregations: [{ fn: "sum", column: "refunded", alias: "refunded" }, { fn: "count", alias: "refunds" }],
      groupBy: ["currency"],
      filters: [...money("paid_at"), { column: "refunded", op: "gt", value: 0 }],
    }),
    // Completion: enrolments finished in the term, by course; the fold keeps the recorded courses.
    completion: on(scope, "enrolments", {
      shape: "categorical",
      aggregations: [{ fn: "count", alias: "finished" }],
      groupBy: ["course_id"],
      filters: [from("completed_at", scope.term.from), until("completed_at", scope.term.to)],
      limit: 1000,
    }),
    // Enrolments by way in: every enrolment held at some time in the term.
    ways: on(scope, "enrolments", {
      shape: "categorical",
      aggregations: [{ fn: "count", alias: "enrolments" }],
      groupBy: ["way"],
      filters: [until("starts_at", scope.term.to), { or: [{ column: "ends_at", op: "is_null" }, from("ends_at", scope.term.from)] }],
    }),
    // Attendance: each session of the class, by mark.
    attendance: on(scope, "attendance", {
      shape: "matrix",
      aggregations: [{ fn: "count", alias: "marks" }],
      groupBy: ["session_id", "mark"],
      filters: [eq("class_id", scope.attendanceClass)],
    }),
  };
  if (!reads("attendance")) delete out["attendance"];
  // Results: each student's average mark in the class's course; the fold counts who is at or over the pass mark.
  for (const r of reads("grades") ? scope.results : []) {
    out[`results:${String(r.classId)}`] = on(scope, "grades", {
      shape: "categorical",
      aggregations: [{ fn: "avg", column: "mark", alias: "average" }],
      groupBy: ["person_id"],
      filters: [eq("course_id", r.courseId), { column: "mark", op: "not_null" }],
      limit: 1000,
    });
  }
  return out;
}

// ── the folds ───────────────────────────────────────────────────────────────

interface Categorical {
  items: { key: string; value: number; values?: Record<string, unknown> }[];
}
interface Matrix {
  rowKeys: string[];
  colKeys: string[];
  cells: (number | null)[][];
}

export interface Figures {
  sales: number;
  refunds: { amount: number; count: number };
  /** Enrolments of recorded courses finished in the term. */
  completion: number;
  /** By `WAY_ROWS` key; a row the comp doesn't draw only when it has any. */
  ways: Record<string, number>;
  /** By session id: the share that attended, in whole percent. */
  attendance: Record<string, number>;
  /** By class id: how many are passing so far, of how many have marks. */
  results: Record<string, { passing: number; marked: number }>;
}

const cents = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));

/** The cards' answers, folded into the figures the screen draws. */
export function foldAnswers(scope: ReportScope, answers: Record<string, unknown>, recordedCourses: ReadonlySet<number>): Figures {
  const cat = (id: string) => answers[id] as Categorical;
  const refundItems = cat("refunds").items;
  const byWay = new Map(cat("ways").items.map((i) => [i.key, i.value]));
  const ways = waysOf((way) => byWay.get(way) ?? 0);
  const m = (answers["attendance"] as Matrix | undefined) ?? { rowKeys: [], colKeys: [], cells: [] };
  const attendance: Record<string, number> = {};
  m.rowKeys.forEach((session, r) => {
    const marks = Object.fromEntries(m.colKeys.map((mark, c) => [mark, m.cells[r]?.[c] ?? 0]));
    attendance[session] = share(marks);
  });
  const results: Figures["results"] = {};
  for (const r of scope.results) {
    if (answers[`results:${String(r.classId)}`] === undefined) continue;
    const averages = cat(`results:${String(r.classId)}`).items.map((i) => i.value);
    results[String(r.classId)] = { passing: averages.filter((a) => a >= r.passMark).length, marked: averages.length };
  }
  return {
    sales: cents(num((answers["sales"] as { value?: unknown }).value)),
    refunds: {
      amount: cents(refundItems.reduce((a, i) => a + num(i.values?.["refunded"] ?? i.value), 0)),
      count: refundItems.reduce((a, i) => a + num(i.values?.["refunds"]), 0),
    },
    completion: cat("completion").items.filter((i) => recordedCourses.has(Number(i.key))).reduce((a, i) => a + i.value, 0),
    ways,
    attendance,
    results,
  };
}

function waysOf(count: (way: string) => number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of WAY_ROWS) {
    const n = row.ways.reduce((a, w) => a + count(w), 0);
    if (row.drawn || n > 0) out[row.key] = n;
  }
  return out;
}

function share(marks: Record<string, number>): number {
  const all = Object.values(marks).reduce((a, n) => a + n, 0);
  const came = ATTENDED.reduce((a, k) => a + (marks[k] ?? 0), 0);
  return all === 0 ? 0 : Math.round((came / all) * 100);
}

// ── the same figures, from the rows ─────────────────────────────────────────

type Row = Record<string, unknown>;

/**
 * The figures worked out from the rows, as the cards define them: the reference the queries are held to. `day` turns a
 * stored date or time into its venue day (`YYYY-MM-DD`), so both sides compare days the same way.
 */
export function figuresFromRows(scope: ReportScope, rows: Record<string, Row[]>, day: (v: unknown) => string | null): Figures {
  const inside = (v: unknown, span: { from: string; to: string }) => {
    const d = day(v);
    return d !== null && d >= span.from && d <= span.to;
  };
  const recorded = new Set((rows["courses"] ?? []).filter((c) => c["kind"] === "recorded").map((c) => Number(c["id"])));
  const paid = (rows["payments"] ?? []).filter((p) => inside(p["paid_at"], scope.money));
  const refunded = paid.filter((p) => num(p["refunded"]) > 0);
  const enrolments = rows["enrolments"] ?? [];
  const held = enrolments.filter((e) => {
    const start = day(e["starts_at"]);
    const end = day(e["ends_at"]);
    return start !== null && start <= scope.term.to && (end === null || end >= scope.term.from);
  });
  const attendance: Record<string, number> = {};
  const bySession = new Map<string, Record<string, number>>();
  for (const a of (rows["attendance"] ?? []).filter((x) => Number(x["class_id"]) === scope.attendanceClass)) {
    const marks = bySession.get(String(a["session_id"])) ?? {};
    marks[String(a["mark"])] = (marks[String(a["mark"])] ?? 0) + 1;
    bySession.set(String(a["session_id"]), marks);
  }
  for (const [session, marks] of bySession) attendance[session] = share(marks);
  const results: Figures["results"] = {};
  for (const r of scope.results) {
    const marks = new Map<string, number[]>();
    for (const g of (rows["grades"] ?? []).filter((x) => Number(x["course_id"]) === r.courseId && x["mark"] !== null && x["mark"] !== undefined)) {
      marks.set(String(g["person_id"]), [...(marks.get(String(g["person_id"])) ?? []), num(g["mark"])]);
    }
    const averages = [...marks.values()].map((m) => m.reduce((a, b) => a + b, 0) / m.length);
    results[String(r.classId)] = { passing: averages.filter((a) => a >= r.passMark).length, marked: averages.length };
  }
  return {
    sales: cents(paid.reduce((a, p) => a + num(p["amount"]), 0)),
    refunds: { amount: cents(refunded.reduce((a, p) => a + num(p["refunded"]), 0)), count: refunded.length },
    completion: enrolments.filter((e) => inside(e["completed_at"], scope.term) && recorded.has(Number(e["course_id"]))).length,
    ways: waysOf((way) => held.filter((e) => e["way"] === way).length),
    attendance,
    results,
  };
}
