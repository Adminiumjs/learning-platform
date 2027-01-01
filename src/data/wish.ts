/**
 * What somebody was doing when they were sent to their e-mail: the page they wanted, and the age they gave where they
 * were making an account. The link in the e-mail opens in a tab of its own, and goes on from here.
 *
 * Kept in this browser for an hour and taken once. It names nobody: the address is kept as a short check only, so that
 * another person who signs in here meanwhile is not led by it, nor given somebody else's answer.
 */
import type { CustomerView } from "../surface-nav.ts";
import type { AgeAnswer } from "./port.ts";

export interface Wish {
  view: CustomerView | null;
  rest: string | null;
  age: AgeAnswer | null;
}
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const SLOT = "learning-wish";
const HOUR = 3_600_000;

/** The pages a visitor is sent to the sign-in from. Nothing else kept here opens anything. */
const VIEWS: ReadonlySet<string> = new Set<CustomerView>([
  "enrol", "course", "programmes", "membership", "seat", "students", "student", "week", "day", "learning", "schedule", "live", "lesson", "class", "rooms", "messages", "account", "money", "team", "referrals", "grades", "report", "work", "assignment", "peer", "quiz", "saved",
]);
const REST = /^[A-Za-z0-9_-]{1,64}$/;

const store = (): Store | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

/** A short check of an address: enough to tell two people apart, and nothing an address can be read back from. */
export function checkOf(email: string): string {
  let h = 0x811c9dc5;
  for (const c of email.trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
  return h.toString(36);
}

export function keepWish(email: string, wish: Wish, now = Date.now(), at: Store | null = store()): void {
  try {
    at?.setItem(SLOT, JSON.stringify({ ...wish, who: checkOf(email), until: now + HOUR }));
  } catch {
    // No room, or none given: they go on from Today instead.
  }
}

/** The wish of the person who has just signed in, and gone from the browser whoever they are. */
export function takeWish(email: string | null, now = Date.now(), at: Store | null = store()): Wish | null {
  try {
    const kept = JSON.parse(at?.getItem(SLOT) ?? "null") as Record<string, unknown> | null;
    at?.removeItem(SLOT);
    if (kept === null || email === null || kept["who"] !== checkOf(email) || typeof kept["until"] !== "number" || kept["until"] < now || kept["until"] > now + HOUR) return null;
    const view = typeof kept["view"] === "string" && VIEWS.has(kept["view"]) ? (kept["view"] as CustomerView) : null;
    return {
      view,
      rest: view !== null && typeof kept["rest"] === "string" && REST.test(kept["rest"]) ? kept["rest"] : null,
      age: kept["age"] === "adult" || kept["age"] === "minor" ? kept["age"] : null,
    };
  } catch {
    return null;
  }
}
