/**
 * O6's one seam onto the Earnings add-on (T12, Q23 A; LA21 for dated refunds and disputes): its ledger lines,
 * statements, payouts and corrections. On the sample the figures are the comps' (`D.LEDGER`, in units) and a write
 * appends to them in memory; on live nothing is read or written until the add-on is installed, and the screen says
 * so. When T12 lands, `earningsOf` and `appendLine` read and write its block, and nothing else changes.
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
  /** Months whose lines were checked against the payments, as the add-on's monthly check reports them. */
  checked: string[];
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
export const sumOf = (lines: Line[]) => Math.round(lines.reduce((a, l) => a + l.amount, 0) * 100) / 100;
export type { Row };
