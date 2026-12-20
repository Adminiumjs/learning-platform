/**
 * S5's address: `enrol/<course>_<way>`, one path segment (`SURFACE_PARAMS`).
 * The way is `o<offer>` (buy it, in parts, or a bundle), `free`, `credit`,
 * `membership` (a plan that opens it, LA60) or `wait` (the waiting list).
 */
export type EnrolWay = { kind: "offer"; offerId: string } | { kind: "free" } | { kind: "credit" } | { kind: "membership" } | { kind: "wait" };

export const enrolRest = (courseId: string, way: EnrolWay): string => `${courseId}_${way.kind === "offer" ? `o${way.offerId}` : way.kind}`;

export function parseEnrol(rest: string | null): { courseId: string; way: EnrolWay } | null {
  if (rest === null) return null;
  const at = rest.lastIndexOf("_");
  if (at <= 0) return null;
  const courseId = rest.slice(0, at);
  const w = rest.slice(at + 1);
  if (w === "free" || w === "credit" || w === "membership" || w === "wait") return { courseId, way: { kind: w } };
  const offer = /^o([A-Za-z0-9-]+)$/.exec(w);
  return offer === null ? null : { courseId, way: { kind: "offer", offerId: offer[1]! } };
}
