/**
 * O6 Earnings and payouts on the sample (the Earnings add-on's block as the comps draw it): Kofi's September,
 * the membership share without names, a statement, a payout in two steps, a correction line. On live, Earnings' own
 * tables: `contract/earnings.contract.test.ts`.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { earningsOf } from "../../staff/earnings.ts";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Earnings, { addCorrection, earnedIn, issueStatement, linesFor, paidFor, recordPayout, sharesFor, statementFor } from "./Earnings.tsx";

const t = translator("en-US");

describe("O6's reading", () => {
  it("Kofi's September: six sales, a refund, two member shares; the statement is what they come to", () => {
    const e = earningsOf(sampleStaff("beatriz"))!;
    const lines = linesFor(e, "kofi", "2026-09");
    expect(lines.map((l) => l.kind)).toEqual(["sale", "sale", "sale", "sale", "sale", "sale", "refund", "membership share", "membership share"]);
    expect(earnedIn(e, "kofi", "2026-09")).toBe(87.64);
    expect(statementFor(e, "kofi", "2026-09")!.amount).toBe(87.64);
    expect(paidFor(e, statementFor(e, "kofi", "2026-09")!)!.date).toBe("2026-10-05");
    expect(sharesFor(e, "kofi", "2026-09").map((s) => [s.lessons["kofi"], s.total, s.amounts["kofi"]])).toEqual([
      [4, 10, 2.98],
      [8, 8, 7.46],
      [0, 5, 0],
    ]);
  });
});

describe("O6's monthly check on the sample (the demo)", () => {
  it("ticks every month the sample took money in: Earnings heard each payment", async () => {
    const port = sampleStaff("beatriz");
    const e = earningsOf(port)!;
    const months = new Set((await port.rows("payments")).filter((p) => p["voided"] !== true).map((p) => String(p["paid_at"]).slice(0, 7)));
    expect(months.size).toBeGreaterThan(1);
    for (const month of months) expect(e.checked, month).toContain(month);
    expect(e.differs ?? {}).toEqual({});
  });
});

describe("O6's writes, on the sample", () => {
  it("issues October's statement, pays it in two steps, then refuses a second payout", () => {
    const port = sampleStaff("beatriz");
    const e = earningsOf(port)!;
    const st = issueStatement(port, e, "kofi", "2026-10", t);
    expect(st).toMatchObject({ payee: "kofi", month: "2026-10", amount: 30.88 });
    expect(() => issueStatement(port, e, "kofi", "2026-10", t)).toThrow("already issued");
    expect(() => recordPayout(port, e, st, "2026-12-01", "Bank transfer outside Adminium", t)).toThrow("today or before");
    const line = recordPayout(port, e, st, "2026-10-13", "Bank transfer outside Adminium", t);
    expect(line).toMatchObject({ kind: "payout", amount: -30.88 });
    expect(() => recordPayout(port, e, st, "2026-10-13", "x", t)).toThrow("already paid");
  });
  it("refuses a payout to a payee without tax details, and adds a correction line, never an edit", () => {
    const port = sampleStaff("beatriz");
    const e = earningsOf(port)!;
    const st = issueStatement(port, e, "ella", "2026-10", t);
    expect(() => recordPayout(port, e, st, "2026-10-13", "x", t)).toThrow("tax details");
    const before = linesFor(e, "kofi", "2026-10").length;
    expect(addCorrection(port, "kofi", -1.5, "Fee charged twice on TSR-P-1022", t)).toMatchObject({ kind: "correction", amount: -1.5 });
    expect(linesFor(e, "kofi", "2026-10")).toHaveLength(before + 1);
    expect(() => addCorrection(port, "kofi", 0, "x", t)).toThrow();
  });
});

describe("O6 boards", () => {
  const draw = (persona: "beatriz" | "kofi") => {
    const port = sampleStaff(persona);
    staff.set({ port, school: "Tessera Languages" });
    return renderToStaticMarkup(
      <I18nProvider>
        <Earnings port={port} />
      </I18nProvider>,
    );
  };
  it("finance: Kofi's lines, the share without names, the check", () => {
    const out = draw("beatriz");
    for (const s of ["Earnings and payouts", "September 2026 · all payees", "Kofi Mensah · lines", "Append-only", "Fri 4 Sep", "TSR-P-1016", "€15.44", "refund", "-€15.44", "Member 1 · 2026-09", "Issue statement", "Record payout…", "Add a correction", "A correction adds a line; it never edits one."]) expect(out).toContain(s);
    for (const s of ["The membership share, September", "€7.46 of their €19.00 went to instructors; your course had", "→", "€2.98", "Rule:", "Lines equal payments for September ✓"]) expect(out).toContain(s);
    expect(out).not.toContain("priyanka");
  });
  it("the head reads the lines and records nothing: who does is said instead of a button", () => {
    const port = sampleStaff("head");
    staff.set({ port, school: "Tessera Languages" });
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Earnings port={port} />
      </I18nProvider>,
    );
    expect(out).toContain("Kofi Mensah · lines");
    for (const s of ["Issue statement", "Record payout…", "Add a correction"]) expect(out).not.toContain(s);
    expect(out).toContain("“Earnings · finance” role");
  });
  it("Kofi: his own lines and statement, no buttons", () => {
    const out = draw("kofi");
    for (const s of ["My earnings", "Kofi Mensah · lines", "TSR-SB-2026-0009", "Self-billed invoice · September", "€87.64", "Thu 1 Oct", "Paid", "Mon 5 Oct", "by bank transfer outside Adminium.", "Tax details: On file (Portugal, self-employed)"]) expect(out).toContain(s);
    expect(out).not.toContain("Record payout");
  });
});

describe("O6's open members' months (LA56)", () => {
  const open = (persona: "beatriz" | "head") => {
    const port = sampleStaff(persona);
    const e = earningsOf(port)!;
    e.open = [
      { month: "2026-09", count: 2, over: true },
      { month: "2026-12", count: 1, over: false },
    ];
    e.openChecks = ["2026-09"];
    staff.set({ port, school: "Tessera Languages" });
    return renderToStaticMarkup(
      <I18nProvider>
        <Earnings port={port} />
      </I18nProvider>,
    );
  };
  it("says how many are open and that nobody is paid on them; finance with Earnings' role closes a month that is over", () => {
    const out = open("beatriz");
    expect(out).toContain("3 member months still open. Nobody is paid on an open month until finance closes it.");
    expect(out).toContain("Close September 2026");
    expect(out).not.toContain("Close December 2026");
    expect(out).toContain("December 2026 can be closed from the first day of the next month.");
    // The check calls the month open, never checked and never a difference.
    expect(out).toContain("September is open: its members&#x27; payments are left out of the check until the month is closed.");
    expect(out).not.toContain("Lines equal payments for September");
  });
  it("draws no Close button for someone without Earnings' role, and still says the months are open", () => {
    const out = open("head");
    expect(out).toContain("3 member months still open.");
    expect(out).not.toContain("Close September 2026");
  });
});
