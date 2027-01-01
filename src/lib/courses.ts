/**
 * E2 Courses, the rule (plan 92 §5 E2, §4.2, §4.7, D50, D57; comp P3 E2 and E2s, `designs/plan-92/build/p3.mjs:30–47`):
 * what each role may change on a course, how a course is shown in the list, and how its ways in read and save.
 * Pure: the screen, the tests and the contract read the same answer.
 *
 * Who changes what (`manifest/roles.ts`, held to it by `courses.test.ts`):
 *   - the head and the owner: everything, publish, new, copy, the ways in;
 *   - a teacher: the course's own settings; a draft goes to review (the head publishes);
 *   - an open-teaching instructor: the words of their course, in draft or in review. Once the school has published it,
 *     the head sends it back to review before the instructor changes it again (D50, T19b A6).
 */
import type { StaffRole } from "../staff/nav.ts";
import type { StaffPort } from "../staff/port.ts";

type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";

/** The Details fields, in the form's order. */
export const DETAIL_FIELDS = ["title", "subtitle", "level", "subject", "description", "places", "waiting_list_on", "reviews_on", "records_sessions", "self_study"] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];

/** Which Details fields each role writes: the role's `writable` columns (`roles.ts`), in the form. */
export const WRITES: Record<StaffRole, readonly DetailField[]> = {
  owner: DETAIL_FIELDS,
  head: DETAIL_FIELDS,
  teacher: ["subtitle", "level", "subject", "description", "places", "waiting_list_on", "reviews_on", "records_sessions"],
  instructor: ["title", "subtitle", "level", "subject", "description"],
  assistant: [],
  office: [],
  finance: [],
};

export type Status = "draft" | "review" | "published" | "retiring" | "retired";

/** The list's status chip: the comps say "Live" for a published course. */
export const STATUS_TONE: Record<Status, "t-pos" | "t-warn" | "t-n"> = { published: "t-pos", review: "t-warn", draft: "t-n", retiring: "t-warn", retired: "t-n" };

/** What a person may do to a course's state from the list. */
export function stateMoves(role: StaffRole | null, course: Row): ("publish" | "review")[] {
  const s = str(course["state"]);
  if (role === "head" || role === "owner") {
    if (s === "draft" || s === "review") return ["publish"];
    // An instructor's published course goes back to review for their next change (D50, T19b A6).
    return s === "published" && course["owner"] === "instructor" ? ["review"] : [];
  }
  if ((role === "teacher" || role === "instructor") && s === "draft") return ["review"];
  return [];
}

/**
 * Whether the course is the school's to reopen before this role changes it: an open-teaching instructor changes a
 * course, its lessons and its work in draft or in review only (`roles.ts`, D50, T19b A6).
 */
export const awaitsReopen = (role: StaffRole | null, course: Row | null): boolean => role === "instructor" && course !== null && str(course["state"]) !== "draft" && str(course["state"]) !== "review";

/** The patch a Details save writes: only the fields the role writes that changed, on a course it may change now. */
export function detailsPatch(role: StaffRole | null, course: Row, form: Partial<Record<DetailField, unknown>>): Row {
  if (awaitsReopen(role, course)) return {};
  const may = new Set(role === null ? [] : WRITES[role]);
  const out: Row = {};
  for (const [k, v] of Object.entries(form) as [DetailField, unknown][]) if (may.has(k) && str(v) !== str(course[k])) out[k] = v;
  return out;
}

/** A course's own offer: the one that sells it alone (not a bundle, not seats), on sale first. */
export function offerOf(offers: Row[], course: Row): Row | null {
  const own = offers.filter((o) => same(o["course_id"], course["id"]) && o["bundle"] !== true && o["seats"] !== true);
  return own.find((o) => o["state"] === "on_sale") ?? own[0] ?? null;
}

/**
 * The price that waits for its course to be published: the course's only offer of its own, a draft with a price. One that
 * was ended or paused was taken off sale on purpose, and one with a day to go on or off sale is held by it: then nothing
 * goes on sale by itself. Nor does a price of a course that is free.
 */
export function waitingOffer(offers: Row[], course: Row): Row | null {
  if (course["open"] === true || course["free_signup"] === true) return null;
  const own = offers.filter((o) => same(o["course_id"], course["id"]) && o["bundle"] !== true && o["seats"] !== true);
  const [only] = own;
  return only !== undefined && own.length === 1 && only["state"] === "draft" && Number(only["price"]) > 0 && str(only["on_sale_from"]) === "" && str(only["on_sale_until"]) === "" ? only : null;
}

/** Put the price that waited on sale with its course: the one the screen named before, and no other. */
export async function sellWith(port: StaffPort, course: Row, named: Row | null): Promise<void> {
  if (named === null) return;
  const now = waitingOffer(await port.rows("offers"), course);
  if (now !== null && same(now["id"], named["id"]) && Number(now["price"]) === Number(named["price"])) await port.update("offers", now["id"], { state: "on_sale" });
}

/** The list's price: the offer's, "Free" for an open or free course, or none. */
export function priceOf(offers: Row[] | null, course: Row): { amount: number } | "free" | null {
  if (course["open"] === true || course["free_signup"] === true) return "free";
  if (offers === null) return null;
  const o = offerOf(offers, course);
  if (o === null) return null;
  return Number(o["price"]) === 0 ? "free" : { amount: Number(o["price"]) };
}

export interface WaysForm {
  kind: string;
  price: string;
  parts: boolean;
  refund: string;
  /** Collection plans that list the course. */
  plans: string[];
  credit: boolean;
}

/** The ways in as the form starts them. */
export function waysFormOf(course: Row, offer: Row | null, planCourses: Row[]): WaysForm {
  return {
    kind: str(course["kind"]) || "recorded",
    price: offer === null ? "" : Number(offer["price"]).toFixed(2),
    parts: offer !== null && Number(offer["parts"]) > 1,
    refund: str(offer?.["refund_rule"]) || "law",
    plans: planCourses.filter((p) => same(p["course_id"], course["id"])).map((p) => str(p["plan_id"])),
    credit: course["credit_able"] === true,
  };
}

/** Parts a course in parts is paid in: three, a month apart (D36, the comp's line). */
export const PARTS = 3;

export type WaysProblem = "price";

/** A price as the school types it ("59", "59.00", "59,00"), or null when it isn't one. */
export function priceValue(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100) / 100;
}

export interface WaysWrites {
  course: Row;
  offer: { create: Row } | { update: Row } | null;
  addPlans: string[];
  removePlans: string[];
}

/** What a Ways-in save writes, or why it can't. A course with no offer gets one at the price typed (a draft until it is published). */
export function waysWrites(course: Row, offer: Row | null, planCourses: Row[], form: WaysForm, sell = false): WaysWrites | WaysProblem {
  const price = form.price.trim() === "" && offer === null ? null : priceValue(form.price);
  if (price === null && !(form.price.trim() === "" && offer === null)) return "price";
  const now = waysFormOf(course, offer, planCourses);
  const coursePatch: Row = {};
  if (form.kind !== now.kind) coursePatch["kind"] = form.kind;
  if (form.credit !== now.credit) coursePatch["credit_able"] = form.credit;
  const parts = form.parts ? PARTS : 1;
  const offerValues: Row = { kind: form.kind, parts, part_price: form.parts && price !== null ? Math.round((price / PARTS) * 100) / 100 : null, refund_rule: form.refund };
  let offerWrite: WaysWrites["offer"] = null;
  if (offer === null) {
    if (price !== null && price > 0)
      offerWrite = { create: { title: str(course["title"]), course_id: course["id"], bundle: false, seats: false, price, state: course["state"] === "published" ? "on_sale" : "draft", ...offerValues } };
  } else {
    const patch: Row = {};
    if (price !== null && price !== Number(offer["price"])) patch["price"] = price;
    for (const [k, v] of Object.entries(offerValues)) if (str(v) !== str(offer[k])) patch[k] = v;
    // Published already, and its price never went on sale: this save puts it there, as the screen says beside the button.
    if (sell && price !== null && price > 0) patch["state"] = "on_sale";
    if (Object.keys(patch).length > 0) offerWrite = { update: patch };
  }
  return {
    course: coursePatch,
    offer: offerWrite,
    addPlans: form.plans.filter((p) => !now.plans.includes(p)),
    removePlans: now.plans.filter((p) => !form.plans.includes(p)),
  };
}

/** The membership plans a course may sit in: collections (by name and price) and credit plans (one switch: `credit_able`). */
export function plansFor(plans: Row[]): { collections: Row[]; credits: Row[] } {
  const live = plans.filter((p) => p["active"] !== false);
  return { collections: live.filter((p) => p["covers"] === "collection"), credits: live.filter((p) => p["covers"] === "credits") };
}

/** A German school sees the FernUSG switch (§4.7; the comp's variant school is "Brücke Sprachen"). */
export const isGerman = (settings: Row | null) => str(settings?.["country"]).toUpperCase() === "DE";
