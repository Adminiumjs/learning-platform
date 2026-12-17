/**
 * Bundles (plan 92 §4.6, D12, D59): several courses sold together for less than one by one.
 *
 *   - A bundle holds at least two courses, each on sale on its own, and costs less than they do one by one (else
 *     there is no reason to offer it): the saving is the difference.
 *   - A bundle is never deleted: buyers keep their courses. It ends (`state` ended) and leaves the shop.
 *   - D59 (EU price indication, LM26): when a price goes down, the struck-through price beside the new one is the
 *     lowest of the 30 days before. `lowest_30d` is kept on the offer with `price_since` (when its price began):
 *     on a cut it is the lower of the price that just ended and the previous lowest, if that was still within 30 days.
 *     A rise clears it (nothing is struck through).
 */
export interface BundleInput {
  title: string;
  courseIds: readonly string[];
  price: number;
}

export type BundleProblem = { kind: "title" } | { kind: "courses" } | { kind: "not_sold"; courseId: string } | { kind: "price" } | { kind: "no_saving"; sum: number };

/** The sum of the courses one by one; null when one of them is not on sale on its own. */
export function sumOf(courseIds: readonly string[], priceOf: (courseId: string) => number | null): number | null {
  let sum = 0;
  for (const c of courseIds) {
    const p = priceOf(c);
    if (p === null) return null;
    sum += p;
  }
  return Math.round(sum * 100) / 100;
}

export function bundleProblem(b: BundleInput, priceOf: (courseId: string) => number | null): BundleProblem | null {
  if (b.title.trim() === "") return { kind: "title" };
  const ids = [...new Set(b.courseIds)];
  if (ids.length < 2) return { kind: "courses" };
  for (const c of ids) if (priceOf(c) === null) return { kind: "not_sold", courseId: c };
  if (!Number.isFinite(b.price) || b.price <= 0 || Math.round(b.price * 100) !== b.price * 100) return { kind: "price" };
  const sum = sumOf(ids, priceOf)!;
  if (b.price >= sum) return { kind: "no_saving", sum };
  return null;
}

export const savingOf = (price: number, sum: number) => Math.round((sum - price) * 100) / 100;

export interface PriceNow {
  price: number;
  lowest30: number | null;
  /** When the current price began; null when not known (then it counts as more than 30 days ago). */
  since: string | null;
}

const DAY = 86_400_000;

/** The patch a price change writes: the new price, when it began, and the lowest of the 30 days before (D59). */
export function priceMove(now: PriceNow, next: number, at: string): { price: number; price_since: string; lowest_30d: number | null } {
  if (next >= now.price) return { price: next, price_since: at, lowest_30d: null };
  const recent = now.since !== null && new Date(at).getTime() - new Date(now.since).getTime() < 30 * DAY;
  const lowest = recent && now.lowest30 !== null ? Math.min(now.lowest30, now.price) : now.price;
  return { price: next, price_since: at, lowest_30d: lowest };
}

/** What a shop shows struck through, if anything: the lowest of the 30 days before a cut, while it is higher. */
export function struckThrough(now: PriceNow, at: string): number | null {
  if (now.lowest30 === null || now.since === null) return null;
  if (new Date(at).getTime() - new Date(now.since).getTime() >= 30 * DAY) return null;
  return now.lowest30 > now.price ? now.lowest30 : null;
}
