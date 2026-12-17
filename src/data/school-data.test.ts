/**
 * The P0 proofs (plan 92 `92-design-prompts.md` P0, the designs' `check.mjs`): the comps' school holds together before
 * any row is written from it. Each `it` is one of P0's lines. The quiz-key proofs stay in the designs: no key is in
 * the app (LA4).
 */
import { describe, expect, it } from "vitest";

import * as D from "./school-data.js";

describe("the calendar", () => {
  it("dates fall on their weekdays in Lisbon, the clock is week 5 of 14, and no class is on a holiday", () => {
    const WD: Record<string, string> = { "2026-10-13": "Tue", "2026-09-14": "Mon", "2026-12-18": "Fri", "2026-10-31": "Sat", "2026-11-13": "Fri", "2026-11-06": "Fri", "2027-01-04": "Mon", "2026-07-10": "Fri" };
    for (const [d, w] of Object.entries(WD)) expect(D.weekday(d), d).toBe(w);
    expect(D.termWeek(D.CLOCK.date)).toBe(5);
    expect(D.termWeeks()).toBe(14);
    for (const list of Object.values(D.SESSIONS) as { date: string }[][]) for (const s of list) expect(D.HOLIDAYS.some((h: { date: string }) => h.date === s.date), s.date).toBe(false);
    expect(D.SESSIONS.c7).toHaveLength(26);
    expect(D.SESSION_TODAY.n).toBe(9);
  });
});

describe("who holds what (D43, D52)", () => {
  it("every source row is written by Adminium, a payment, a membership or staff with an enrol right, never the student", () => {
    for (const e of D.ENROLMENTS as { person: string; course: string; writtenBy: string }[]) {
      expect(["payments", "engine", "membership"].includes(e.writtenBy) || /^staff:(rui|ines)$/.test(e.writtenBy), `${e.person}/${e.course}`).toBe(true);
    }
  });

  it("holds() agrees with the boards", () => {
    expect(D.holds("aylin", "c2")).toMatchObject({ yes: true, way: "A Pick 3 credit" });
    expect(D.holds("tom", "c3").yes).toBe(false);
    expect(D.holds("grace", "c3").yes).toBe(false);
    expect(D.holds("aylin", "c3").yes).toBe(false);
    for (const [p, c] of [["aylin", "c7"], ["joana", "c7"], ["leo", "c8"]]) expect(D.holds(p, c).yes, `${p}/${c}`).toBe(true);
    expect(D.holds("leo", "c8", D.CLOCK.date, "guardian").yes).toBe(false);
    expect(D.holds("anyone", "c5").yes).toBe(true);
    expect(D.holds("leo", "c4").yes).toBe(false);
  });
});

describe("minors, guardians and approvals (D39, D45)", () => {
  it("no payment is a minor's, and nothing is charged for Leo's course", () => {
    for (const p of D.PAYMENTS as { code: string; person: string }[]) expect(D.isMinor(p.person), p.code).toBe(false);
    expect((D.PAYMENTS as { person: string }[]).some((p) => p.person === "leo")).toBe(false);
  });

  it("an active link has both proofs, an invited one is not confirmed, and approvals go to an active guardian", () => {
    for (const l of D.GUARDIAN_LINKS as { guardian: string; student: string; state: string; mailboxProved?: string; confirmed: { by: string } | null }[]) {
      if (l.state === "active") {
        expect(l.mailboxProved, `${l.guardian}→${l.student}`).toBeTruthy();
        expect(l.confirmed?.by, `${l.guardian}→${l.student}`).toBe(D.isMinor(l.student) ? "office" : "student");
      }
      if (l.state === "invited") expect(l.confirmed).toBeNull();
    }
    for (const a of D.APPROVALS as { guardian: string; student: string; charged: boolean }[]) {
      expect(D.guardianLinkState(a.guardian, a.student)).toBe("active");
      expect(a.charged).toBe(false);
    }
    for (const p of D.PEOPLE as { name: string; age?: number }[]) if (p.age !== undefined) expect(p.age, p.name).toBeGreaterThanOrEqual(D.SCHOOL.minimumAge);
  });
});

describe("credits (Q14, D35)", () => {
  it("are never overspent, Aylin has two left, and Tom's progress is kept", () => {
    for (const c of D.CREDITS as { used: unknown[]; given: number }[]) expect(c.used.length).toBeLessThanOrEqual(c.given);
    expect(D.creditsLeft("aylin")).toBe(2);
    expect((D.CREDITS as { person: string; progress?: { c3: number[] } }[]).find((c) => c.person === "tom")!.progress!.c3[0]).toBe(4);
  });
});

describe("money", () => {
  it("each payment is net + VAT, a company's carries no VAT, and Stripe's fee is 1.5% + €0.25", () => {
    for (const p of D.PAYMENTS as { code: string; net: number; vat: number; gross: number; b2b?: boolean; way: string; fee: number }[]) {
      expect(p.net + p.vat, p.code).toBe(p.gross);
      if (p.b2b === true) expect(p.vat, p.code).toBe(0);
      if (p.way === "Online · Stripe") expect(p.fee, p.code).toBe(Math.round(p.gross * 0.015) + 25);
    }
  });

  it("the ledger adds up: sale lines, per-member shares, the statement and the payout (Q22, D48)", () => {
    type Line = { id: string; payee: string; kind: string; date: string; amount: number; school: number; fee: number; vat: number; gross: number; payableFrom?: string };
    const kofi = (D.LEDGER.lines as Line[]).filter((l) => l.payee === "kofi");
    for (const l of kofi.filter((x) => x.kind === "sale")) expect(l.amount + l.school + l.fee + l.vat, l.id).toBe(l.gross);
    for (const s of D.LEDGER.shares as { member: string; shareable: number; net: number; fee: number; part: number; kofiAmount: number }[]) {
      expect(s.shareable, s.member).toBe(s.net - s.fee);
      expect(s.part, s.member).toBe(Math.round(s.shareable / 2));
      expect(s.kofiAmount, s.member).toBeLessThanOrEqual(s.part);
    }
    const sep = kofi.filter((l) => l.date.startsWith("2026-09")).reduce((a, l) => a + l.amount, 0);
    expect(D.STATEMENTS[0].amount).toBe(sep);
    expect(kofi.find((l) => l.kind === "payout")!.amount).toBe(-sep);
    expect(kofi.filter((l) => l.kind === "refund")).toHaveLength(1);
    const ella = (D.LEDGER.lines as Line[]).filter((l) => l.payee === "ella");
    expect(ella.find((l) => l.kind === "referral")!.payableFrom).toBe(D.addDays("2026-10-07", 30));
    expect(ella.find((l) => l.kind === "refused")!.amount).toBe(0);
    expect(D.fmtMoney(ella.find((l) => l.kind === "referral")!.amount)).toBe("€9.59");
  });

  it("invoices: Harbourline's reverse charge, Teen B1's twelve fees, and Maya's credit note (D60, CR-INV-1)", () => {
    type Invoice = { no: string; what: string; amount: number; state: string; reverseCharge?: boolean; perSeat?: number; seats?: number };
    const invoices = D.INVOICES as Invoice[];
    const h = invoices.find((i) => i.no === "TSR-2026-0130")!;
    expect(h.reverseCharge).toBe(true);
    expect(h.amount).toBe(h.perSeat! * h.seats!);
    const teen = invoices.filter((i) => i.what.startsWith("Teen B1"));
    expect(teen).toHaveLength(12);
    expect(teen.reduce((a, i) => a + i.amount, 0)).toBe(432000);
    expect(teen.filter((i) => i.state === "paid")).toHaveLength(11);
    const cn = D.CREDIT_NOTES[0];
    expect(invoices.find((i) => i.no === cn.invoice)?.state).toBe("paid");
    expect(cn.amount).toBe(12000);
  });
});

describe("withdrawals (D55)", () => {
  it("are refunded within 14 days of receipt, and Bruno's kept share and refund make €420.00", () => {
    for (const w of D.WITHDRAWALS as { person: string; refundBy: string; refunded: string; received: { date: string } }[]) {
      expect(w.refundBy, w.person).toBe(D.addDays(w.received.date, 14));
      expect(w.refunded <= w.refundBy, w.person).toBe(true);
    }
    const b = (D.WITHDRAWALS as { person: string; kept: number; back: number }[]).find((w) => w.person === "bruno")!;
    expect(b.kept + b.back).toBe(42000);
    expect(D.fmtMoney(b.kept)).toBe("€32.30");
  });
});

describe("names", () => {
  it("every payer and every name in the grading queue is someone the sample knows", () => {
    const known = new Set<string>([
      ...(D.PEOPLE as { name: string }[]).map((p) => p.name),
      ...(D.STAFF as { name: string }[]).map((s) => s.name),
      ...(Object.values(D.ROSTERS) as string[][]).flat(),
      ...(D.SEAT_HOLDERS as { name: string }[]).map((x) => x.name),
    ]);
    for (const p of D.PAYMENTS as { person: string }[]) expect(D.person(p.person) !== undefined || known.has(p.person) || (D.MEMBERSHIPS as { person: string }[]).some((m) => m.person === p.person), p.person).toBe(true);
    for (const g of D.GRADING_QUEUE as { person: string }[]) expect(known.has(g.person), g.person).toBe(true);
  });
});
