/**
 * Affiliates (plan 92 §4.6, D49, D58; comps P5 S23, P8 "Referral (S23)", P9 C2 payees). The rules a sale is
 * credited by; the ledger they feed is the Earnings add-on's (Q23 A), so on live Earnings credits the line from the payment's referral code (LA54).
 *
 *   - Attribution only by a click on the school's own host, kept on the server; the cookie only after consent.
 *     Without the cookie a click still counts for a purchase in the same visit (P8: "Ella still gets the sale if you
 *     buy in this visit").
 *   - The LAST click within the window wins (a newer link replaces an older one); none older than the window.
 *   - No commission on one's own purchase: the buyer is the affiliate, or pays with the affiliate's address or card.
 *   - Only an active affiliate earns; a paused or ended one's click credits no one.
 *   - Commission: the affiliate's own rate, else the school's, of the price less VAT (P9 C2 "20% of the price less VAT").
 *   - A hold before a line is payable (at least the 14-day withdrawal period); a refund inside the hold refuses the
 *     line; a refund after it is a correction on the ledger, never an edit of the line.
 *   - Statements show amounts, never buyers.
 */
export const CLICK_DAYS = 30;
export const MIN_HOLD_DAYS = 14;
const DAY = 86_400_000;

export interface Click {
  affiliateId: string;
  at: string;
  /** Allowed the cookie; without it the click lasts this visit only. */
  cookie: boolean;
  visit: string;
}

export interface Affiliate {
  id: string;
  personId: string;
  state: "applied" | "active" | "paused" | "ended";
  rate: number | null;
  /** What identifies the affiliate as a payer: their e-mail and card fingerprints. */
  email: string | null;
  cards: readonly string[];
}

export interface Sale {
  at: string;
  visit: string;
  buyerId: string;
  buyerEmail: string | null;
  card: string | null;
  /** The price paid, VAT included, and the VAT rate in percent. */
  gross: number;
  vatRate: number;
}

export type Why = "own_purchase" | "not_active" | "refunded";
export type Credit = { kind: "none" } | { kind: "refused"; affiliateId: string; why: Why } | { kind: "earned"; affiliateId: string; amount: number; payableAt: string };

const round2 = (n: number) => Math.round(n * 100) / 100;
const norm = (e: string | null) => (e === null ? null : e.trim().toLowerCase());

/** The click a sale is credited to: the last one still alive at the sale. */
export function lastClick(clicks: readonly Click[], sale: Pick<Sale, "at" | "visit">): Click | null {
  const t = new Date(sale.at).getTime();
  const alive = clicks.filter((c) => {
    const ct = new Date(c.at).getTime();
    if (ct > t) return false;
    if (c.cookie) return t - ct <= CLICK_DAYS * DAY;
    return c.visit === sale.visit;
  });
  return alive.sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
}

export const isOwn = (a: Affiliate, s: Sale) => a.personId === s.buyerId || (a.email !== null && norm(a.email) === norm(s.buyerEmail)) || (s.card !== null && a.cards.includes(s.card));

export const commissionOf = (gross: number, vatRate: number, rate: number) => round2((gross / (1 + vatRate / 100)) * (rate / 100));

export function credit(clicks: readonly Click[], affiliates: readonly Affiliate[], sale: Sale, school: { rate: number; holdDays: number }): Credit {
  const c = lastClick(clicks, sale);
  if (c === null) return { kind: "none" };
  const a = affiliates.find((x) => x.id === c.affiliateId);
  if (a === undefined) return { kind: "none" };
  if (a.state !== "active") return { kind: "refused", affiliateId: a.id, why: "not_active" };
  if (isOwn(a, sale)) return { kind: "refused", affiliateId: a.id, why: "own_purchase" };
  const hold = Math.max(MIN_HOLD_DAYS, school.holdDays);
  return { kind: "earned", affiliateId: a.id, amount: commissionOf(sale.gross, sale.vatRate, a.rate ?? school.rate), payableAt: new Date(new Date(sale.at).getTime() + hold * DAY).toISOString() };
}

/** A refund of a credited sale: inside the hold the line is refused; after it, a correction of minus the amount. */
export function onRefund(line: { amount: number; payableAt: string }, refundedAt: string): { kind: "refuse"; why: "refunded" } | { kind: "correct"; amount: number } {
  return refundedAt < line.payableAt ? { kind: "refuse", why: "refunded" } : { kind: "correct", amount: -line.amount };
}

/** The moves staff make on an affiliate (`states.ts`: applied → active | ended; active ↔ paused; → ended). */
export type Move = "approve" | "pause" | "resume" | "end";
export const MOVES: Record<Affiliate["state"], Move[]> = { applied: ["approve", "end"], active: ["pause", "end"], paused: ["resume", "end"], ended: [] };
export const stateAfter: Record<Move, Affiliate["state"]> = { approve: "active", pause: "paused", resume: "active", end: "ended" };

/** A rate staff may set: 0 < rate ≤ 90, to the cent; empty = the school's. */
export function rateProblem(v: string): "range" | null {
  if (v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 90 && Math.round(n * 100) === n * 100 ? null : "range";
}
