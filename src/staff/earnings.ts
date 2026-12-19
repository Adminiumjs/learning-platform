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

/**
 * The monthly check: each month's sale lines of the school's own (a course's, a plan's) against the app's payments
 * taken that month, voided ones left out. Equal, the month is checked; else both sums are said. A payment that posts no
 * sale (a bundle's) shows as a difference: it is money Earnings has not heard of.
 */
export function monthlyCheck(lines: Row[], payments: Row[]): { checked: string[]; differs: Record<string, { lines: number; paid: number }> } {
  const sums = new Map<string, { lines: number; paid: number }>();
  const at = (month: string) => sums.get(month) ?? (sums.set(month, { lines: 0, paid: 0 }), sums.get(month)!);
  const cents = (v: unknown) => Math.round(num(v) * 100);
  for (const l of lines) if (l["kind"] === "sale" && (l["payee_id"] === null || l["payee_id"] === undefined)) at(monthOf(day(l["on"]))).lines += cents(l["amount"]);
  for (const p of payments) if (p["voided"] !== true && str(p["paid_at"]) !== "") at(monthOf(day(p["paid_at"]))).paid += cents(p["amount"]);
  const checked: string[] = [];
  const differs: Record<string, { lines: number; paid: number }> = {};
  for (const [month, sum] of [...sums].sort(([a], [b]) => a.localeCompare(b))) {
    if (sum.lines === sum.paid) checked.push(month);
    else differs[month] = { lines: sum.lines / 100, paid: sum.paid / 100 };
  }
  return { checked, differs };
}

/** Earnings' rows as O6 draws them: the payees this person reaches, their lines, their statements. */
export function earningsFrom(rows: { payees: Row[]; lines: Row[]; statements: Row[]; payments?: Row[] }): Earnings {
  const lines = rows.lines.flatMap((l): Line[] => {
    const kind = KIND_OF[str(l["kind"])];
    if (kind === undefined || l["payee_id"] === null || l["payee_id"] === undefined) return [];
    const label = str(l["label"]);
    return [{ id: `L${str(l["id"])}`, payee: str(l["payee_id"]), date: day(l["on"]), kind, course: label === "" ? null : label, ref: label, amount: num(l["amount"]), member: null, why: l["why"] === null || l["why"] === undefined ? null : str(l["why"]) }];
  });
  return {
    payees: rows.payees.map((p) => ({ id: str(p["id"]), name: str(p["name"]), tax: str(p["tax_number"]) === "" ? null : [str(p["tax_country"]), str(p["tax_number"])].filter((x) => x !== "").join(" ") })),
    lines,
    // A member's share by completed lessons (Q22 A) is not posted yet (LA56): no shares on a live install.
    shares: [],
    statements: rows.statements.map((st) => ({ key: str(st["id"]), no: str(st["number"]) || `#${str(st["id"])}`, payee: str(st["payee_id"]), month: monthOf(day(st["period_to"])), issued: day(st["issued_on"]), kind: "Self-billed invoice", amount: num(st["total"]) })),
    ...(rows.payments === undefined ? { checked: [] } : monthlyCheck(rows.lines, rows.payments)),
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
  return earningsFrom({ payees, lines, statements, ...(payments === undefined ? {} : { payments }) });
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
