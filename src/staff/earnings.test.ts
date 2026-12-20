/**
 * Earnings' rows as O6 reads them on a live install (`staff/earnings.ts`): a payee's lines, and the monthly check of the
 * school's sale lines against the app's payments.
 */
import { describe, expect, it } from "vitest";

import { earningsFrom, monthEnd, monthlyCheck, openMonths, splitCents } from "./earnings.ts";

const sale = (on: string, amount: string, payee: number | null = null, kind = "sale") => ({ kind, on, amount, payee_id: payee });
const paid = (at: string, amount: number, voided = false) => ({ paid_at: at, amount, voided });

describe("the monthly check on live data", () => {
  it("a month whose school's sale lines equal its payments is checked; voided payments and payees' lines are left out", () => {
    const lines = [sale("2026-10-02", "72.57"), sale("2026-10-02", "29.50", 7, "share"), sale("2026-10-05", "19.00"), sale("2026-10-05", "-3.55", null, "vat")];
    const payments = [paid("2026-10-02T09:00:00.000Z", 72.57), paid("2026-10-05T10:00:00.000Z", 19), paid("2026-10-06T10:00:00.000Z", 50, true)];
    expect(monthlyCheck(lines, payments)).toEqual({ checked: ["2026-10"], differs: {}, openChecks: [] });
  });
  it("a payment Earnings never heard of shows as a difference, with both sums", () => {
    expect(monthlyCheck([sale("2026-11-01", "19.00")], [paid("2026-11-01T08:00:00.000Z", 19), paid("2026-11-03T08:00:00.000Z", 120)])).toEqual({ checked: [], differs: { "2026-11": { lines: 19, paid: 139 } }, openChecks: [] });
  });
  it("a member's month still open is open, never a difference; closed, it is checked again (LA56)", () => {
    const member = { ...paid("2026-11-03T08:00:00.000Z", 12), id: 9 };
    const open = [{ id: 1, payment_id: 9, month: "2026-11-01", amount: 12, closed: false }];
    expect(monthlyCheck([sale("2026-11-01", "19.00")], [paid("2026-11-01T08:00:00.000Z", 19), member], open)).toEqual({ checked: [], differs: {}, openChecks: ["2026-11"] });
    expect(openMonths(open, "2026-11-20")).toEqual([{ month: "2026-11", count: 1, over: false }]);
    expect(openMonths(open, "2026-12-01")).toEqual([{ month: "2026-11", count: 1, over: true }]);
    const closed = [{ ...open[0]!, closed: true }];
    expect(monthlyCheck([sale("2026-11-01", "19.00"), sale("2026-11-03", "12.00")], [paid("2026-11-01T08:00:00.000Z", 19), member], closed)).toEqual({ checked: ["2026-11"], differs: {}, openChecks: [] });
    expect(openMonths(closed, "2026-12-01")).toEqual([]);
  });
  it("splits a payment's cents by lessons to the cent, the cents left over to the largest remainders", () => {
    expect(splitCents(1900, [2, 1])).toEqual([1267, 633]);
    expect(splitCents(1000, [1, 1, 1])).toEqual([334, 333, 333]);
    expect(splitCents(355, [3, 1]).reduce((a, x) => a + x, 0)).toBe(355);
    expect(splitCents(500, [])).toEqual([]);
  });
  it("draws a payee's lines and leaves the school's own out; a statement files up to its month's end", () => {
    const e = earningsFrom({ payees: [{ id: 7, name: "Kofi Mensah", tax_country: "PT", tax_number: "PT1" }], lines: [{ id: 1, ...sale("2026-10-02", "72.57") }, { id: 2, ...sale("2026-10-02", "29.50", 7, "share"), label: "Pronunciation Lab" }], statements: [] });
    expect(e.payees).toEqual([{ id: "7", name: "Kofi Mensah", tax: "PT PT1" }]);
    expect(e.lines).toMatchObject([{ payee: "7", kind: "sale", amount: 29.5, course: "Pronunciation Lab" }]);
    expect(e.checked).toEqual([]);
    expect(monthEnd("2026-02")).toBe("2026-02-28");
  });
});
