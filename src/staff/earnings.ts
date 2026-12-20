/**
 * O6's one seam onto the Earnings add-on (D48, Q23 A; LA21 for dated refunds and disputes): its ledger lines,
 * statements, payouts and corrections. On the sample the figures are the comps' (`D.LEDGER`, in units) and a write
 * appends to them in memory. On a live install they are Earnings' own tables (`earnings/<table>`), read through the
 * app's roles (`roles.ts`: finance and the head every payee's, an instructor their own), and written only by someone
 * holding Earnings' own "Earnings · finance" role: a statement, a payout or a correction is a row of its table, and
 * Earnings writes the lines. With Earnings not here for the app, the screen says so.
 */
import type { Row, StaffPort } from "./port.ts";

export type LineKind = "sale" | "refund" | "membership share" | "payout" | "referral" | "refused" | "correction";
export interface Line {
  id: string;
  payee: string;
  date: string;
  kind: LineKind;
  course: string | null;
  ref: string;
  amount: number;
  member: string | null;
  why: string | null;
}
export interface Share {
  member: string;
  month: string;
  gross: number;
  part: number;
  total: number;
  /** Completed lessons in each payee's courses. */
  lessons: Record<string, number>;
  amounts: Record<string, number>;
}
export interface Statement {
  /** Earnings' row, on a live install: what a payout names. */
  key?: string;
  no: string;
  payee: string;
  month: string;
  issued: string;
  kind: string;
  amount: number;
}
export interface Earnings {
  payees: { id: string; name: string; tax: string | null }[];
  lines: Line[];
  shares: Share[];
  statements: Statement[];
  /** Months whose school's sale lines equal the app's payments that month. */
  checked: string[];
  /** Months where they differ, with both sums: the check on live data (the sample draws none). */
  differs?: Record<string, { lines: number; paid: number }>;
  /**
   * Members' months not yet closed (LA56), by the month their period starts: nobody is paid on them until finance closes
   * the month. `over` once that month has ended on the school's calendar, the first day it may be closed.
   */
  open?: { month: string; count: number; over: boolean }[];
  /** Months of the check holding a payment of a member's month still open: open, never a difference. */
  openChecks?: string[];
  rule: string;
}

export class EarningsWaits extends Error {}

export function earningsOf(port: StaffPort): Earnings | null {
  return port.extra?.earnings ?? null;
}

/** A line is appended, never edited: a mistake is fixed by a correction line. */
export function appendLine(port: StaffPort, line: Omit<Line, "id">): Line {
  const e = earningsOf(port);
  if (e === null) throw new EarningsWaits("Earnings");
  const added = { ...line, id: `L${e.lines.length + 1}` };
  e.lines.push(added);
  return added;
}
export function addStatement(port: StaffPort, s: Statement): Statement {
  const e = earningsOf(port);
  if (e === null) throw new EarningsWaits("Earnings");
  e.statements.push(s);
  return s;
}

export const monthOf = (day: string) => day.slice(0, 7);

/** An Earnings table as the staff port names it. */
export const earningsTable = (table: string) => `earnings/${table}`;

/** What this person may record in Earnings: each is a row of its table, Earnings' own role's to add. */
export interface EarningsRights {
  issue: boolean;
  pay: boolean;
  correct: boolean;
}
export function rightsOf(port: StaffPort): EarningsRights {
  const can = (table: string) => port.me().can(earningsTable(table), "create");
  return { issue: can("statements"), pay: can("payouts"), correct: can("corrections") };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const day = (v: unknown) => str(v).slice(0, 10);

/**
 * How O6 names a line Earnings wrote for a payee. The school's own lines (the sale, its VAT and fee) and a dispute's
 * flag are not a payee's, and are left out; a refund undone gives the share back, drawn as a sale.
 */
const KIND_OF: Record<string, LineKind> = { share: "sale", restore: "sale", referral: "referral", refund: "refund", dispute: "refund", refused: "refused", correction: "correction", payout: "payout" };

/** A member's month still open (LA56): made for a period's payment, not yet closed by finance. Nothing of it is posted. */
export const openMonth = (m: Row): boolean => m["closed"] !== true && num(m["amount"]) > 0;

/**
 * The monthly check: each month's sale lines of the school's own (a course's, a plan's) against the app's payments
 * taken that month, voided ones left out. Equal, the month is checked; else both sums are said. A payment that posts no
 * sale (a bundle's) shows as a difference: it is money Earnings has not heard of. A member's month still open is left
 * out of both: its month is open, never a difference, until finance closes it.
 */
export function monthlyCheck(lines: Row[], payments: Row[], memberMonths: Row[] = []): { checked: string[]; differs: Record<string, { lines: number; paid: number }>; openChecks: string[] } {
  const stillOpen = new Set(memberMonths.filter(openMonth).map((m) => str(m["payment_id"])));
  const sums = new Map<string, { lines: number; paid: number }>();
  const at = (month: string) => sums.get(month) ?? (sums.set(month, { lines: 0, paid: 0 }), sums.get(month)!);
  const cents = (v: unknown) => Math.round(num(v) * 100);
  const opened = new Set<string>();
  for (const l of lines) if (l["kind"] === "sale" && (l["payee_id"] === null || l["payee_id"] === undefined)) at(monthOf(day(l["on"]))).lines += cents(l["amount"]);
  for (const p of payments) {
    if (p["voided"] === true || str(p["paid_at"]) === "") continue;
    if (stillOpen.has(str(p["id"]))) opened.add(monthOf(day(p["paid_at"])));
    else at(monthOf(day(p["paid_at"]))).paid += cents(p["amount"]);
  }
  const checked: string[] = [];
  const differs: Record<string, { lines: number; paid: number }> = {};
  for (const [month, sum] of [...sums].sort(([a], [b]) => a.localeCompare(b))) {
    if (sum.lines !== sum.paid) differs[month] = { lines: sum.lines / 100, paid: sum.paid / 100 };
    else if (!opened.has(month)) checked.push(month);
  }
  return { checked, differs, openChecks: [...opened].filter((m) => differs[m] === undefined).sort() };
}

/** The members' months still open, by month, and whether that month is over by `today` (the first day it may close). */
export function openMonths(memberMonths: Row[], today: string): { month: string; count: number; over: boolean }[] {
  const by = new Map<string, number>();
  for (const m of memberMonths) if (openMonth(m)) by.set(monthOf(day(m["month"])), (by.get(monthOf(day(m["month"]))) ?? 0) + 1);
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => ({ month, count, over: month < monthOf(today) }));
}

/**
 * Split `total` cents by `weights` into whole cents that add up to it exactly: each its floor, and the cents left over
 * to the largest remainders (the first on a tie).
 */
export function splitCents(total: number, weights: number[]): number[] {
  const all = weights.reduce((a, w) => a + w, 0);
  if (all <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / all);
  const out = exact.map((x) => Math.floor(x));
  let left = total - out.reduce((a, x) => a + x, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i]! += 1;
    left -= 1;
  }
  return out;
}

/**
 * Finance's close of a month of members (O6, LA56): each member month of that month is shared among the courses the
 * member completed lessons in, by lessons, to the cent (the VAT in it likewise); a month with no lesson completed is
 * left to the plan. Closing it posts it all to Earnings, once, as lines of the member month, which a refund of its
 * payment gives back. A member month already closed is never closed again.
 */
export async function closeMonth(port: StaffPort, month: string): Promise<number> {
  const months = (await port.rows("member_months")).filter((m) => openMonth(m) && monthOf(day(m["month"])) === month);
  if (months.length === 0) return 0;
  const courseMonths = (await port.rows("course_months")).filter((c) => monthOf(day(c["month"])) === month && (c["member_month_id"] === null || c["member_month_id"] === undefined));
  const cents = (v: unknown) => Math.round(num(v) * 100);
  for (const m of months) {
    const mine = courseMonths.filter((c) => str(c["person_id"]) === str(m["person_id"]) && num(c["lessons"]) > 0);
    const amount = cents(m["amount"]);
    const vat = cents(m["vat"]);
    const weights = mine.map((c) => num(c["lessons"]));
    const slices = splitCents(amount, weights);
    const vats = splitCents(vat, weights);
    for (const [i, c] of mine.entries()) await port.update("course_months", c["id"] as string | number, { member_month_id: m["id"], slice: slices[i]! / 100, slice_vat: vats[i]! / 100 });
    const rest = mine.length === 0 ? { rest: amount / 100, rest_vat: vat / 100 } : {};
    await port.update("member_months", m["id"] as string | number, { ...rest, closed: true });
  }
  return months.length;
}

/** Earnings' rows as O6 draws them: the payees this person reaches, their lines, their statements. */
/**
 * O6's member-by-member card from the LA56 lines (Q22 A): each closed member month, its lessons by course, and what
 * Earnings wrote each payee for its courses' slices. The close posts each course's slice as a line of the member month
 * (its source), named by the course's title: a payee's line is matched to its course month by that name.
 */
export function sharesFrom(memberMonths: Row[], courseMonths: Row[], lines: Row[]): Share[] {
  const bySource = new Map<string, Row[]>();
  for (const l of lines) {
    if (!/member_months$/.test(str(l["source_table"])) || l["payee_id"] === null || l["payee_id"] === undefined || l["kind"] !== "share") continue;
    const key = str(l["source_row"]);
    bySource.set(key, [...(bySource.get(key) ?? []), l]);
  }
  return memberMonths
    .filter((m) => m["closed"] === true || m["closed"] === 1)
    .flatMap((m): Share[] => {
      const mine = courseMonths.filter((c) => str(c["member_month_id"]) === str(m["id"]) && num(c["lessons"]) > 0);
      if (mine.length === 0) return [];
      const lessons: Record<string, number> = {};
      const amounts: Record<string, number> = {};
      const counted = new Set<string>();
      for (const l of bySource.get(str(m["id"])) ?? []) {
        const payee = str(l["payee_id"]);
        const course = mine.find((c) => str(c["course_title"]) === str(l["label"]));
        if (course === undefined) continue;
        amounts[payee] = Math.round(((amounts[payee] ?? 0) + num(l["amount"])) * 100) / 100;
        if (!counted.has(`${payee}:${str(course["id"])}`)) {
          counted.add(`${payee}:${str(course["id"])}`);
          lessons[payee] = (lessons[payee] ?? 0) + num(course["lessons"]);
        }
      }
      const part = Math.round(Object.values(amounts).reduce((a, x) => a + x, 0) * 100) / 100;
      return [{ member: str(m["person_id"]), month: monthOf(day(m["month"])), gross: num(m["amount"]), part, total: mine.reduce((a, c) => a + num(c["lessons"]), 0), lessons, amounts }];
    });
}

export function earningsFrom(rows: { payees: Row[]; lines: Row[]; statements: Row[]; payments?: Row[]; memberMonths?: Row[]; courseMonths?: Row[]; today?: string }): Earnings {
  const lines = rows.lines.flatMap((l): Line[] => {
    const kind = KIND_OF[str(l["kind"])];
    if (kind === undefined || l["payee_id"] === null || l["payee_id"] === undefined) return [];
    const label = str(l["label"]);
    return [{ id: `L${str(l["id"])}`, payee: str(l["payee_id"]), date: day(l["on"]), kind, course: label === "" ? null : label, ref: label, amount: num(l["amount"]), member: null, why: l["why"] === null || l["why"] === undefined ? null : str(l["why"]) }];
  });
  return {
    payees: rows.payees.map((p) => ({ id: str(p["id"]), name: str(p["name"]), tax: str(p["tax_number"]) === "" ? null : [str(p["tax_country"]), str(p["tax_number"])].filter((x) => x !== "").join(" ") })),
    lines,
    // A member's share by completed lessons (Q22 A, LA56), posted at the month's close as sales of the courses.
    shares: sharesFrom(rows.memberMonths ?? [], rows.courseMonths ?? [], rows.lines),
    statements: rows.statements.map((st) => ({ key: str(st["id"]), no: str(st["number"]) || `#${str(st["id"])}`, payee: str(st["payee_id"]), month: monthOf(day(st["period_to"])), issued: day(st["issued_on"]), kind: "Self-billed invoice", amount: num(st["total"]) })),
    ...(rows.payments === undefined ? { checked: [] } : { ...monthlyCheck(rows.lines, rows.payments, rows.memberMonths ?? []), open: openMonths(rows.memberMonths ?? [], rows.today ?? "9999-12-31") }),
    rule: "",
  };
}

/** O6's block: the sample's in memory; on live, Earnings' tables as this person reads them, or null without Earnings. */
export async function loadEarnings(port: StaffPort): Promise<Earnings | null> {
  if (port.source === "sample") return earningsOf(port);
  if (!port.addOns().includes("earnings")) return null;
  const read = async (table: string) => (port.me().can(earningsTable(table), "read") ? port.rows(earningsTable(table)) : []);
  const [payees, lines, statements] = await Promise.all([read("payees"), read("lines"), read("statements")]);
  // The check needs the school's payments: finance and the head read them, an instructor does not.
  const payments = port.me().can("payments", "read") ? await port.rows("payments") : undefined;
  const memberMonths = port.me().can("member_months", "read") ? await port.rows("member_months") : [];
  const courseMonths = port.me().can("course_months", "read") ? await port.rows("course_months") : [];
  return earningsFrom({ payees, lines, statements, memberMonths, courseMonths, today: port.today(), ...(payments === undefined ? {} : { payments }) });
}

/** The last day of a month (`YYYY-MM`): what a statement files up to. */
export const monthEnd = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);

/** Live: a statement filing the payee's open lines up to the month's end (Earnings numbers it and files the lines). */
export const fileStatement = (port: StaffPort, payee: string, month: string) => port.create(earningsTable("statements"), { payee_id: Number(payee), period_to: monthEnd(month) });
/** Live: a payout recorded against a statement (money sent outside Adminium; Earnings writes its line). */
export const filePayout = (port: StaffPort, st: Statement, on: string, cash: boolean) =>
  port.create(earningsTable("payouts"), { payee_id: Number(st.payee), statement_id: st.key === undefined ? null : Number(st.key), amount: st.amount, paid_on: on, method: cash ? "cash" : "bank-transfer", reference: st.no });
/** Live: a correction line, plus or minus, with why. */
export const fileCorrection = (port: StaffPort, payee: string, amount: number, why: string) => port.create(earningsTable("corrections"), { payee_id: Number(payee), amount, why });
export const sumOf = (lines: Line[]) => Math.round(lines.reduce((a, l) => a + l.amount, 0) * 100) / 100;
export type { Row };
