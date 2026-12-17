import { describe, expect, it } from "vitest";

import { commissionOf, credit, lastClick, MOVES, onRefund, rateProblem, type Affiliate, type Click, type Sale } from "./affiliates.ts";

const ella: Affiliate = { id: "a1", personId: "p-ella", state: "active", rate: 20, email: "ella@example.com", cards: ["fp-ella"] };
const ana: Affiliate = { id: "a2", personId: "p-ana", state: "active", rate: null, email: null, cards: [] };
const school = { rate: 10, holdDays: 30 };
const sale = (o: Partial<Sale> = {}): Sale => ({ at: "2026-10-07T09:40:00.000Z", visit: "v2", buyerId: "p-hugo", buyerEmail: "hugo@example.com", card: "fp-hugo", gross: 72.57, vatRate: 23, ...o });
const click = (affiliateId: string, at: string, cookie = true, visit = "v1"): Click => ({ affiliateId, at, cookie, visit });

describe("attribution (D49)", () => {
  it("the last click within 30 days wins; a cookieless click only in its own visit", () => {
    expect(lastClick([click("a1", "2026-10-01T10:00:00Z"), click("a2", "2026-10-05T10:00:00Z")], sale())?.affiliateId).toBe("a2");
    expect(lastClick([click("a1", "2026-09-01T10:00:00Z")], sale())).toBeNull();
    expect(lastClick([click("a1", "2026-10-07T09:00:00Z", false, "v1")], sale())).toBeNull();
    expect(lastClick([click("a1", "2026-10-07T09:00:00Z", false, "v2")], sale())?.affiliateId).toBe("a1");
    expect(lastClick([click("a1", "2026-10-08T09:00:00Z")], sale())).toBeNull();
  });
  it("Hugo's sale of Business English Emails earns Ella 20% of the price less VAT, payable after the hold", () => {
    expect(credit([click("a1", "2026-10-06T10:00:00Z")], [ella], sale(), school)).toEqual({ kind: "earned", affiliateId: "a1", amount: 11.8, payableAt: "2026-11-06T09:40:00.000Z" });
    expect(commissionOf(123, 23, 10)).toBe(10);
    // Without a rate of their own, the school's.
    expect(credit([click("a2", "2026-10-06T10:00:00Z")], [ana], sale({ gross: 123 }), school)).toMatchObject({ amount: 10 });
  });
  it("no commission on one's own purchase: the same person, e-mail or card", () => {
    const c = [click("a1", "2026-10-06T10:00:00Z")];
    for (const s of [sale({ buyerId: "p-ella" }), sale({ buyerEmail: " Ella@Example.com " }), sale({ card: "fp-ella" })]) expect(credit(c, [ella], s, school)).toEqual({ kind: "refused", affiliateId: "a1", why: "own_purchase" });
  });
  it("a paused or ended affiliate earns nothing; the hold is never under 14 days", () => {
    expect(credit([click("a1", "2026-10-06T10:00:00Z")], [{ ...ella, state: "paused" }], sale(), school)).toMatchObject({ kind: "refused", why: "not_active" });
    expect(credit([click("a1", "2026-10-06T10:00:00Z")], [ella], sale(), { rate: 10, holdDays: 3 })).toMatchObject({ payableAt: "2026-10-21T09:40:00.000Z" });
  });
  it("a refund inside the hold refuses the line; after, a correction", () => {
    const line = { amount: 11.8, payableAt: "2026-11-06T09:40:00.000Z" };
    expect(onRefund(line, "2026-10-20T00:00:00.000Z")).toEqual({ kind: "refuse", why: "refunded" });
    expect(onRefund(line, "2026-11-10T00:00:00.000Z")).toEqual({ kind: "correct", amount: -11.8 });
  });
  it("staff moves and rates", () => {
    expect(MOVES.applied).toEqual(["approve", "end"]);
    expect(MOVES.ended).toEqual([]);
    expect(["", "20", "12.5"].map(rateProblem)).toEqual([null, null, null]);
    expect(["0", "95", "1.234", "x"].map(rateProblem)).toEqual(["range", "range", "range", "range"]);
  });
});
