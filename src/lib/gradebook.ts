/**
 * A gradebook's weighted result (plan 92 §4.6 "Gradebook categories and weights", E15, S14): one rule for the staff
 * screen and the student's Grades, so both say the same number.
 *
 *   - Each item's mark is a share of its `out_of` (no `out_of`: the course's scale, 100 or 20).
 *   - A category's share is the plain mean of its marked items; an item not marked yet ("Not yet") is left out.
 *   - The result is the weighted mean of the categories that have a mark, each by its weight, over the weights of
 *     those categories alone: a term half-way through reads what is marked so far, never a zero for what isn't.
 *   - Items with no category count as one category of their own, weighted by what the named ones leave of 100.
 *   - No category weights at all: the plain mean of every marked item.
 *
 * The result is on the course's scale: a percent, or out of 20. Letters show the percent (a school's own bands are
 * T17's look); nothing here ranks or sorts students.
 */

export type Scale = "percent" | "twenty" | "letters";

export interface BookCategory {
  id: string;
  name: string;
  /** Percent of the result; null when the school set none. */
  weight: number | null;
}

export interface BookItem {
  id: string;
  categoryId: string | null;
  /** What the mark is out of; null takes the scale's (100, or 20). */
  outOf: number | null;
}

/** The top of a scale: what a mark with no `out_of` is out of. */
export const scaleTop = (scale: Scale): number => (scale === "twenty" ? 20 : 100);

/** The weighted result as a share (0–1) of full marks, or null when nothing is marked. */
export function resultShare(categories: readonly BookCategory[], items: readonly BookItem[], markOf: (itemId: string) => number | null, scale: Scale): number | null {
  const top = scaleTop(scale);
  const share = (i: BookItem): number | null => {
    const m = markOf(i.id);
    if (m === null) return null;
    const out = i.outOf !== null && i.outOf > 0 ? i.outOf : top;
    return Math.max(0, Math.min(1, m / out));
  };
  const known = new Set(categories.map((c) => c.id));
  const groups = new Map<string, number[]>();
  for (const i of items) {
    const s = share(i);
    if (s === null) continue;
    const key = i.categoryId !== null && known.has(i.categoryId) ? i.categoryId : "";
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  if (groups.size === 0) return null;
  const weighted = categories.some((c) => c.weight !== null && c.weight > 0);
  if (!weighted) {
    const all = [...groups.values()].flat();
    return all.reduce((a, b) => a + b, 0) / all.length;
  }
  const named = categories.reduce((a, c) => a + Math.max(0, c.weight ?? 0), 0);
  const weightOf = (key: string) => (key === "" ? Math.max(0, 100 - named) : Math.max(0, categories.find((c) => c.id === key)?.weight ?? 0));
  let sum = 0;
  let weights = 0;
  for (const [key, shares] of groups) {
    const w = weightOf(key);
    if (w === 0) continue;
    sum += w * (shares.reduce((a, b) => a + b, 0) / shares.length);
    weights += w;
  }
  return weights === 0 ? null : sum / weights;
}

/** The result on the course's scale, rounded as a mark is shown: one decimal. */
export function resultOn(share: number | null, scale: Scale): number | null {
  if (share === null) return null;
  const v = share * (scale === "twenty" ? 20 : 100);
  return Math.round(v * 10) / 10;
}

/** What is wrong with a set of weights, or null: each 0–100, a name each, names not repeated, and 100 in all. */
export type WeightsProblem = { kind: "name" } | { kind: "repeat"; name: string } | { kind: "range"; name: string } | { kind: "sum"; sum: number };

export function weightsProblem(rows: readonly { name: string; weight: number | null }[]): WeightsProblem | null {
  const seen = new Set<string>();
  for (const r of rows) {
    const name = r.name.trim();
    if (name === "") return { kind: "name" };
    const key = name.toLocaleLowerCase("en-US");
    if (seen.has(key)) return { kind: "repeat", name };
    seen.add(key);
    if (r.weight === null || !Number.isFinite(r.weight) || r.weight < 0 || r.weight > 100) return { kind: "range", name };
  }
  const sum = Math.round(rows.reduce((a, r) => a + (r.weight ?? 0), 0) * 100) / 100;
  if (rows.length > 0 && sum !== 100) return { kind: "sum", sum };
  return null;
}

/** A typed mark is a number from 0 to what the item is out of, with at most two decimals; "" clears it. */
export function parseMark(text: string, outOf: number): { ok: true; mark: number | null } | { ok: false } {
  const t = text.trim().replace(",", ".");
  if (t === "") return { ok: true, mark: null };
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { ok: false };
  const n = Number(t);
  return n >= 0 && n <= outOf ? { ok: true, mark: n } : { ok: false };
}
