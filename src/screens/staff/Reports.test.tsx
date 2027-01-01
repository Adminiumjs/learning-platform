/**
 * O8 Reports on the sample: the term on show and its scope (the money's span, the classes and their pass marks from
 * O9), and the board as the comp draws it (DT16-2's sample figures, the small-group rule, no ranking).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import Reports, { currentTerm, scopeFor, type ReportData } from "./Reports.tsx";

const port = sampleStaff("head");
const data = async (): Promise<ReportData> => ({ terms: await port.rows("terms"), classes: await port.rows("classes"), sessions: await port.rows("sessions"), settings: (await port.rows("settings"))[0]! });

describe("O8's scope", () => {
  it("shows the term today falls in, else the last begun", async () => {
    const { terms } = await data();
    expect(currentTerm(terms, "2026-10-13")).toMatchObject({ name: "Term 1", school_year: "2026/27" });
    expect(currentTerm(terms, "2026-12-30")).toMatchObject({ name: "Term 1" });
    expect(currentTerm(terms, "2026-08-01")).toMatchObject({ name: "Term 3", school_year: "2025/26" });
  });
  it("spans the money from the first of the year's first month to today, and takes O9's pass marks", async () => {
    const d = await data();
    const term = currentTerm(d.terms, "2026-10-13")!;
    const scope = scopeFor(term, d, "2026-10-13", null);
    expect(scope.money).toEqual({ from: "2026-09-01", to: "2026-10-13" });
    expect(scope.term).toEqual({ from: "2026-09-14", to: "2026-12-18" });
    expect(scope.attendanceClass).toBe(1);
    expect(scope.results.slice(0, 2)).toEqual([
      { classId: 1, courseId: 7, passMark: 60 },
      { classId: 2, courseId: 8, passMark: 10 },
    ]);
    // A year gone by ends on its last day.
    const old = d.terms.find((t) => t["school_year"] === "2025/26")!;
    expect(scopeFor(old, d, "2026-10-13", null).money).toEqual({ from: "2026-04-01", to: "2026-07-10" });
  });
});

describe("O8 board", () => {
  it("the comp's cards, on the sample's own figures", async () => {
    const d = await data();
    const figures = await port.reports(scopeFor(currentTerm(d.terms, "2026-10-13")!, d, "2026-10-13", null));
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Reports port={port} preload={d} figures={figures} />
      </I18nProvider>,
    );
    for (const s of ["Sales, 1 Sep – 13 Oct", "€1,609.00", "VAT included", "Refunds", "−€485.70", "3 refunds", "Fees outstanding", "€360.00", "1 invoice · Teen B1", "Completion · recorded", "fewer than 5", "finished this term"]) expect(out).toContain(s);
    for (const s of ["Enrolments by way in · Term 1", "Enrolled by the office", "Paid once or in parts", "Company seats", "Membership", "Free with an account", "Groups under 5 are shown as “fewer than 5”."]) expect(out).toContain(s);
    expect(out).toContain("Attendance · B1 Evenings, sessions 1–8");
    expect(out).toContain("B1 Evenings — Term 1");
    expect(out).toContain("Teen B1 — 2026/27");
    expect(out).toContain("5 marked");
    expect(out).toContain("Counts and shares only. No student is ranked.");
    expect(out).toContain("2026/27 · Term 1");
  });
  it("a live install without the Invoices add-on says so in the fees card", async () => {
    const d = await data();
    const figures = await port.reports(scopeFor(currentTerm(d.terms, "2026-10-13")!, d, "2026-10-13", null));
    const live = { ...port, source: "live" as const, extra: null };
    const out = renderToStaticMarkup(
      <I18nProvider>
        <Reports port={live} preload={d} figures={figures} />
      </I18nProvider>,
    );
    expect(out).toContain("Comes with the Invoices add-on");
    expect(out).not.toContain("€360.00");
  });
});
