/**
 * The port over the public client, on the school's browser key (connected and
 * hosted builds). Each read and write goes through an entry of
 * `src/manifest/public.ts`; a door that waits (`doors.ts`) throws `WaitingDoor`.
 */
import { PublicApiError, type PublicClient } from "@adminiumjs/public-client";

import { catalogueOf, type GradeScale, type Row } from "./catalogue.ts";
import type { CertificateCheck, CourseGrades, PurchaseView, ReferralsView, ReportCardView, WithdrawalView } from "./port.ts";
import { named, refFor, type RawDoors } from "./doors.ts";
import { liveDoors } from "./publicLive.ts";
import { liveTalk } from "./publicTalk.ts";
import { liveQuiz } from "./publicQuiz.ts";
import { billingOf, billingRow } from "../lib/billing.ts";
import { invoicePaper, myInvoices } from "./publicFees.ts";
import { referralCookie, setReferralCookie } from "./referralCookie.ts";
import { schoolOf } from "./schoolRow.ts";
import { written } from "@adminiumjs/legal-kit";
import type { LegalShelf } from "./port.ts";
import { MembershipsUnread, refusedStillPaying, stillPaying, StillPays, type StillPaying } from "./stillPaying.ts";
import { SignInError, TooMany, WaitingDoor, WithdrawRefused, type Application, type CodeResult, type Conversation, type Holding, type EnrolDone, type LearnerPort, type Me, type MyMembership } from "./port.ts";

/** At most this many pages of one list: a catalogue is a school's, never a marketplace's. */
const MOST_PAGES = 20;

/** Every row of a list, page by page (by cursor where the entry pages so, else by offset). */
export async function listAll(client: Pick<PublicClient, "list">, ref: string): Promise<Row[]> {
  const out: Row[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < MOST_PAGES; n += 1) {
    const page = await client.list<Row>(ref, cursor === undefined ? { offset: out.length } : { cursor });
    out.push(...page.data);
    if (typeof page.cursor?.next === "string") {
      cursor = page.cursor.next;
      continue;
    }
    const p = page.page;
    if (p === undefined || page.data.length === 0) break;
    if (p.total !== null ? out.length < p.total : page.data.length === p.limit) continue;
    break;
  }
  return out;
}

const byNewest = (a: Row, b: Row) => String(b["created_at"] ?? "").localeCompare(String(a["created_at"] ?? ""));

/** A sign-in refusal, in the screen's words. */
export function problemOf(error: unknown): SignInError {
  if (error instanceof SignInError) return error;
  if (!(error instanceof PublicApiError)) return new SignInError("other");
  if (error.elsewhere !== null) return new SignInError("elsewhere", error.elsewhere.home);
  switch (error.code) {
    case "PUBLIC_CODE_TOO_SOON":
      return new SignInError("too-soon");
    case "PUBLIC_CODE_UNAVAILABLE":
      return new SignInError("no-mail");
    case "PUBLIC_CODE_LOCKED":
    case "PUBLIC_CLAIM_LOCKED":
    case "PUBLIC_CODE_LIMIT":
    case "PUBLIC_RATE_LIMITED":
      return new SignInError("locked");
    case "PUBLIC_CODE_EXPIRED":
      return new SignInError("expired");
    case "PUBLIC_CODE_WRONG":
      return new SignInError("wrong");
    case "PUBLIC_SWITCHED_OFF":
      return new SignInError("closed");
    case "PUBLIC_NETWORK_UNAVAILABLE":
      return new SignInError("offline");
    default:
      return new SignInError("other");
  }
}

const rethrow = (error: unknown): never => {
  throw problemOf(error);
};

/** Sent too often from one address or one place is not a line that is down: the page says another thing. */
const tooMany = (error: unknown): never => {
  if (error instanceof PublicApiError && (error.status === 429 || error.code === "PUBLIC_LIMIT_REACHED" || error.code === "PUBLIC_RATE_LIMITED")) throw new TooMany();
  throw error;
};

/** The key of the plan somebody typed the name of, in any case and spacing; null when it is no plan's name. */
export function planNamed(typed: string, plans: readonly Row[]): string | null {
  const flat = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const found = plans.filter((p) => flat(p["name"]) === flat(typed));
  return found.length === 1 ? String(found[0]!["id"]) : null;
}

/** What stands in the way of the erasure (`stillPaying.ts`). A failed read throws: not knowing is no reason to erase. */
async function readStillPaying(client: PublicClient): Promise<StillPaying | null> {
  try {
    const { memberships } = await client.memberships.mine();
    // The plans say how long a cancelled membership is bound: read only for one.
    const bound = memberships.some((m) => m.way === "provider" && m.status !== "ended" && m.endsAt !== null);
    return stillPaying(memberships, bound ? (await client.memberships.available()).plans : [], Date.now());
  } catch (error) {
    // The answer of an install that has no memberships at all.
    if (error instanceof PublicApiError && error.code === "PUBLIC_REF_NOT_FOUND") return null;
    throw new MembershipsUnread(error);
  }
}

/** Whether Adminium ended this person's session because their account is erased. */
async function wasForgotten(client: PublicClient): Promise<boolean> {
  if (client.sessionEnded() === null) await client.list("people", { limit: 1 }).catch(() => null);
  return client.sessionEnded() === "forgotten";
}

const strOf = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const decOf = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const numOf = (v: unknown): number => decOf(v) ?? 0;
const scaleOf = (v: unknown): GradeScale => (v === "twenty" || v === "letters" ? v : "percent");

/** The 14 days to withdraw from a purchase not started (D55). */
const WITHDRAW_DAYS = 14;

/** A purchase row as S20m lists it. */
export function purchaseOf(p: Row, offer: Row | undefined, certs: readonly Row[], withdrawn: ReadonlySet<string>, now: number, payments: readonly Row[] = []): PurchaseView {
  const paid = payments.filter((x) => String(x["purchase_id"]) === String(p["id"])).sort((a, b) => String(b["paid_at"]).localeCompare(String(a["paid_at"])))[0];
  const boughtAt = String(p["created_at"]);
  const courseId = offer?.["course_id"] == null ? null : String(offer["course_id"]);
  // The 14 days run from the payment (Adminium's withdraw door counts them so); a purchase that gave the right up says so.
  const end = new Date(String(p["paid_at"] ?? boughtAt)).getTime() + WITHDRAW_DAYS * 86_400_000;
  const noRight = p["no_right"] === undefined ? p["start_now"] === "digital" : numOf(p["no_right"]) === 1;
  const open = !noRight && !withdrawn.has(String(p["id"])) && (p["state"] === undefined || p["state"] === "paid") && end > now;
  const price = numOf(p["price"]);
  return {
    id: String(p["id"]),
    title: strOf(offer?.["title"]) ?? "",
    courseId,
    kind: String(p["kind"] ?? ""),
    boughtAt,
    price,
    currency: strOf(p["currency"]) ?? "EUR",
    parts: numOf(p["parts"]) || 1,
    partsPaid: numOf(p["parts_paid"]),
    lastPaid: paid === undefined ? null : { amount: numOf(paid["amount"]), on: String(paid["paid_at"]) },
    nextPartOn: null,
    until: null,
    refundRule: strOf(p["refund_rule"]),
    finished: courseId !== null && certs.some((c) => String(c["course_id"]) === courseId),
    withdrawUntil: open ? new Date(end).toISOString() : null,
    startNow: strOf(p["start_now"]),
    refund: decOf(p["refund"]) ?? price,
    kept: numOf(p["kept"]),
    sessionsHad: decOf(p["sessions_had"]),
    sessionsOf: decOf(p["sessions_of"]),
  };
}

/** A withdrawal row as S20s draws it. */
export function withdrawalOf(w: Row, title: string): WithdrawalView {
  return {
    id: String(w["id"]),
    purchaseId: String(w["purchase_id"]),
    title,
    receivedAt: String(w["received_at"]),
    refundBy: String(w["refund_by"]),
    // Nothing started at once: a digital course not started, given back in full.
    kind: w["kind"] == null || w["kind"] === "" ? "not_started" : String(w["kind"]),
    sessionsHad: decOf(w["sessions_had"]),
    sessionsOf: decOf(w["sessions_of"]),
    kept: numOf(w["kept"]),
    refund: numOf(w["refund"]),
    refundedAt: strOf(w["refunded_at"]),
    state: w["state"] === "refunded" ? "refunded" : w["state"] === "refused" ? "refused" : "received",
  };
}

/** The address a referral link opens (`/r/<code>`, under this build's base). */
export function referralLink(code: string): string {
  if (typeof location === "undefined") return `/r/${code}`;
  return `${location.origin}/r/${code}`;
}

/**
 * The learner's port on a live install. `raw` sends the doors the client has no method for (a guardian's links, a seat
 * taken, the calendar feed, the session code: `doors.ts`); without it those doors wait as before.
 */
/** A day of Earnings' (`YYYY-MM-DD`) as a moment the screens read back as the same day in any school's zone. */
const noonOf = (day: unknown): string => `${String(day).slice(0, 10)}T12:00:00Z`;

/**
 * An affiliate's own lines in Earnings (LA54), through the app's `publicReads` on `lines`: read by the entry on the
 * key whose columns are Earnings' public ones. Null while the key has none (Earnings not here, or switched off).
 */
async function earnedLines(bare: PublicClient, client: PublicClient): Promise<Row[] | null> {
  const refs = typeof bare.config === "function" ? (await bare.config().catch(() => null))?.refs : undefined;
  const ref = refs === undefined ? undefined : Object.entries(refs).find(([r, c]) => /lines_read(_\d+)?$/.test(r) && c.actions.includes("read") && c.expose.includes("payable_on"))?.[0];
  return ref === undefined ? null : listAll(client, ref);
}

export function publicSource(bare: PublicClient, raw: RawDoors | null = null): LearnerPort {
  const client = named(bare);
  const doors = liveDoors(client, raw, Date.now);
  const talk = liveTalk(client);
  // S6 (LA13): "keep me signed in" is answered before the code is checked, so the server keeps the device.
  let remember = false;
  // Somebody's own first visit: it says that the account is theirs, and is written as soon as their code or link has
  // opened (`VISIT`, main.tsx: also when the tab is closed right then), or on the next page they open. One row a person:
  // a second is refused, which is as good.
  const visited = new Set<string>();
  const visit = async (): Promise<void> => {
    await client.create("first_visits", {}).catch(() => undefined);
  };
  const visitOnce = async (id: string): Promise<void> => {
    if (visited.has(id)) return;
    const there = await client.list<Row>("first_visits", { limit: 1 });
    if (there.data.length === 0) await client.create("first_visits", {});
    visited.add(id);
  };
  // D49: the signed-in buyer's click for a link they allowed, kept now when the one they made was a stranger's.
  const myClick = async (affiliateId: string | null): Promise<string | null> => {
    if (affiliateId === null) return null;
    const mine = async () => (await listAll(client, "referrals#mine").catch(() => [] as Row[])).filter((r) => String(r["affiliate_id"]) === affiliateId);
    let clicks = await mine();
    if (clicks.length === 0) {
      await client.create<Row>("referrals#click", { affiliate_id: affiliateId }).catch(() => null);
      clicks = await mine();
    }
    const click = clicks.find((r) => Number(r["own"]) !== 1);
    return click === undefined ? null : String(click["id"]);
  };
  // D49: a referral link's row, opened by its own code; none for a code that opens nothing.
  const links = new Map<string, Promise<{ id: string; name: string } | null>>();
  const linkOf = (code: string) => {
    const key = code.trim().toUpperCase();
    let found = links.get(key);
    if (found === undefined) {
      found = client.list<Row>("affiliates#link", { code: key, limit: 1 }).then(
        ({ data }) => (data[0] === undefined ? null : { id: String(data[0]["id"]), name: String(data[0]["link_name"] ?? "").split(" ")[0]! }),
        (e: unknown) => {
          const status = (e as { status?: number }).status;
          if (status === 404 || status === 403 || status === 400) return null;
          throw e;
        },
      );
      links.set(key, found);
    }
    return found;
  };
  return {
    source: "public",
    school: async () => {
      const { data } = await client.list("settings", { limit: 1 });
      return schoolOf(data[0] ?? {});
    },
    // The public config names no modules yet (LA29): the visitor's and the creator's menus only.
    modules: async () => null,
    me: async (): Promise<Me | null> => {
      const who = await client.signedInAs();
      if (who === null) return null;
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const row = data[0];
      if (row === undefined) return null;
      // Not written for any reason, they are still themselves: it is tried again on the next page.
      await visitOnce(String(row["id"])).catch(() => undefined);
      return {
        id: String(row["id"]),
        name: typeof row["name"] === "string" ? row["name"] : null,
        email: who.email,
        language: typeof row["language"] === "string" ? row["language"] : null,
        ageConfirmed: row["age_confirmed"] === true,
        minor: row["minor"] === true,
        certificateName: row["certificate_name"] === "full" ? "full" : "initials",
        // Read from the learner's classes in slice 3 (the school's menus wait on LA29 anyway).
        inSchool: false,
        // A guardian session is LA10's (D45): no public entry reads a guardian's links yet.
        guards: false,
      };
    },
    requestLink: async (email, lang) => {
      await client.requestLink({ email: email.trim(), lang }).catch(rethrow);
    },
    verifyCode: async (email, code): Promise<CodeResult> => {
      const result = await client.verifyLinkCode({ email: email.trim(), code: code.replace(/\s/g, ""), ...(remember ? { remember: true } : {}) }).catch(rethrow);
      if (result.ok) await visit();
      return result.ok ? { ok: true } : { ok: false, triesLeft: result.triesLeft };
    },
    openLink: async (token) => {
      const opened = (await client.openLink(token, remember ? { remember: true } : undefined).catch(rethrow)) !== false;
      if (opened) await visit();
      return opened;
    },
    makeAccount: async ({ name, email, language, seat }) => {
      const asked = { name: name.trim(), email: email.trim().toLowerCase(), language };
      await (seat === undefined ? client.create("sign_ups", { ...asked, came_by: "self" }) : client.create("sign_ups#seat", { ...asked, came_by: "seat", seat_code: seat })).catch(tooMany).catch((error: unknown) => {
        if (error instanceof TooMany) throw new SignInError("too-many");
        return rethrow(error);
      });
    },
    takeSeat: async (id) => {
      if (raw === null) throw new WaitingDoor(["LA6"]);
      try {
        await raw.send("POST", `/public/seats/${await raw.ref("seat_holders", "read")}/${encodeURIComponent(id)}/take`, {});
        return true;
      } catch (error) {
        const { status } = error as { status?: number };
        if (status === 404 || status === 409 || status === 410 || status === 400) return false;
        throw error;
      }
    },
    confirmAge: async (answer) => {
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const id = data[0]?.["id"];
      if (id === undefined) throw new SignInError("other");
      await client.update("people#details", String(id), { age_confirmed: true, ...(answer === "minor" ? { minor: true } : {}) });
    },
    tooYoung: async () => {
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const row = data[0];
      if (row === undefined) throw new SignInError("other");
      const made = row["came_by"] === "self" || row["came_by"] === "seat";
      const holdsNothing = async () => {
        for (const ref of ["enrolments", "purchases", "course_unlocks", "applications", "class_members", "seats"]) if ((await client.list(ref, { limit: 1 })).data.length > 0) return false;
        return (await readStillPaying(client)) === null;
      };
      if (made && (await holdsNothing())) {
        try {
          await client.forgetMe();
          await client.signOut().catch(() => undefined);
          return "erased";
        } catch (error) {
          // Refused, as they hold something after all: the account stays, and the school is told. Any other failure is said.
          if (!(error instanceof PublicApiError && error.status >= 400 && error.status < 500 && error.status !== 429)) throw error;
        }
      }
      await client.update("people#details", String(row["id"]), { too_young: true });
      await client.signOut();
      return "told";
    },
    signOut: () => client.signOut(),
    signOutEverywhere: () => client.signOutEverywhere(),
    keepSignedIn: async (on) => {
      remember = on;
    },

    catalogue: async () => {
      const refs = ["courses", "offers", "offer_courses", "membership_plans", "plan_courses", "programmes", "programme_courses", "terms", "year_levels", "term_breaks"] as const;
      const lists = await Promise.all(refs.map((ref) => listAll(client, ref)));
      const [courses, offers, offer_courses, membership_plans, plan_courses, programmes, programme_courses, terms, year_levels, term_breaks] = lists as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
      return catalogueOf({ courses, offers, offer_courses, membership_plans, plan_courses, programmes, programme_courses, terms, year_levels, term_breaks });
    },
    holdings: async (): Promise<Holding[]> => {
      if ((await client.signedInAs()) === null) return [];
      const [enrolled, unlocks] = await Promise.all([listAll(client, "enrolments"), listAll(client, "course_unlocks").catch(() => [] as Row[])]);
      // Refunded or withdrawn, the course is no longer theirs, and may be bought again. Just bought after it was closed,
      // it is theirs already, while Adminium still puts its state and its last day right.
      const justBought = (e: Row) => Number(e["bought_since_shut"] ?? 0) === 1 || Number(e["bought_since_end"] ?? 0) === 1;
      const over = (e: Row) => typeof e["ends_at"] === "string" && Date.parse(e["ends_at"]) < Date.now();
      const stateOf = (e: Row) => (Number(e["purchase_open"] ?? 1) === 0 ? "ended" : justBought(e) ? "active" : over(e) ? "ended" : e["state"]);
      const held: Holding[] = enrolled.map((e) => ({
        courseId: String(e["course_id"]),
        way: e["way"] as Holding["way"],
        state: stateOf(e) as Holding["state"],
        lessonsDone: typeof e["lessons_done"] === "number" ? e["lessons_done"] : null,
        // 0 is "not counted", as a new enrolment has it: never "all of none done", which would hide the course as finished.
        lessonsOf: typeof e["lessons_of"] === "number" && e["lessons_of"] > 0 ? e["lessons_of"] : null,
        finishedAt: strOf(e["completed_at"]),
      }));
      // A course a membership opens by an unlock (a credit, or a course being paid in parts) and no enrolment of its own.
      for (const u of unlocks) {
        if (u["recalled_at"] != null || held.some((h) => h.courseId === String(u["course_id"]))) continue;
        held.push({ courseId: String(u["course_id"]), way: (u["kind"] === "parts" ? "parts" : "credit") as Holding["way"], state: "active" as Holding["state"], lessonsDone: null, lessonsOf: null, finishedAt: null });
      }
      return held;
    },
    saved: async () => {
      if ((await client.signedInAs()) === null) return [];
      return (await listAll(client, "saved_courses"))
        .filter((r) => r["saved"] === true)
        .sort(byNewest)
        .map((r) => String(r["course_id"]));
    },
    // One row per course: unsaving clears `saved`, saving again sets it on the same row (`access.ts`).
    setSaved: async (courseId, on) => {
      const row = (await listAll(client, "saved_courses")).find((r) => String(r["course_id"]) === courseId);
      if (row !== undefined) await client.update("saved_courses", String(row["id"]), { saved: on });
      else if (on) await client.create("saved_courses", { course_id: courseId, saved: true });
    },
    applications: async (): Promise<Application[]> => {
      if ((await client.signedInAs()) === null) return [];
      return (await listAll(client, "applications")).map((a) => ({
        programmeId: String(a["programme_id"]),
        termId: a["term_id"] === null || a["term_id"] === undefined ? null : String(a["term_id"]),
        state: String(a["state"]),
      }));
    },
    apply: async (programmeId, termId) => {
      await client.create("applications", { programme_id: programmeId, ...(termId === null ? {} : { term_id: termId }) });
    },

    now: () => Date.now(),
    paysOnline: async () => (await bare.payments.available()).online,
    joinOnline: async () => (await client.memberships.available()).ways.provider,
    // A plan's key is its row's (`membership_plans.id`). The credits a period has left are the app's unlocks, not readable yet (LA1).
    memberships: async (): Promise<MyMembership[]> => {
      if ((await client.signedInAs()) === null) return [];
      return (await client.memberships.mine()).memberships.map((m) => ({
        id: m.id,
        planId: m.plan,
        current: m.current,
        ending: m.status === "cancelling",
        over: m.status === "ended",
        paidThrough: m.paidThrough,
        endsAt: m.endsAt,
        creditsLeft: null,
        renewsAt: m.renewsAt,
        cancelTakesAt: m.cancelTakesAt,
        nextPlanId: m.nextPlan,
        // Adminium says whether the right stands (`withdraw`); its days run from joining, or from a UK renewal.
        withdrawUntil: !m.actions.includes("withdraw") ? null : (m.coolingOffUntil ?? new Date(new Date(m.startedAt).getTime() + WITHDRAW_DAYS * 86_400_000).toISOString()),
        renewalOnly: m.coolingOffUntil != null,
        can: { cancel: m.actions.includes("cancel"), undo: m.actions.includes("undo-cancel"), change: m.actions.includes("change"), manage: m.actions.includes("manage") },
      }));
    },
    cancelMembership: async (id, lang) => (await client.memberships.cancel(id, { locale: lang })).url,
    undoCancel: async (id) => (await client.memberships.undoCancel(id)).url,
    withdrawMembership: async (id) => {
      const answer = await client.memberships.withdraw(id).catch((error: unknown) => {
        if (error instanceof PublicApiError && error.code === "PUBLIC_MEMBERSHIP_REFUSED") throw new WithdrawRefused(String(error.params["reason"] ?? ""));
        throw error;
      });
      return answer.pending === true ? "pending" : answer.refund === null ? "nothing" : "due";
    },
    changePlan: async (id, planId) => (await client.memberships.change(id, planId, "renewal")).url,
    manageCard: async (id, lang) => (await client.memberships.manage(id, { locale: lang })).url,

    // Account (slice 7): details, purchases, withdrawals and referrals are served; the rest waits.
    saveDetails: async (name, language) => {
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const id = data[0]?.["id"];
      if (id === undefined) throw new SignInError("other");
      await client.update("people#name", String(id), { name: name.trim(), ...(language === null ? {} : { language }) });
    },
    stillPaying: () => readStillPaying(client),
    forgetMe: async () => {
      try {
        const paying = await readStillPaying(client);
        if (paying !== null) throw new StillPays(paying);
        await client.forgetMe();
      } catch (error) {
        const refused = refusedStillPaying(error);
        if (refused !== null) throw new StillPays(refused);
        // No answer came back, now or the time before: the erasure may have been made all the same, and the session says so.
        const said = error instanceof StillPays || (error instanceof PublicApiError && error.status >= 400 && error.status < 500);
        if (said || !(await wasForgotten(client))) throw error;
      }
    },
    purchases: async (): Promise<PurchaseView[]> => {
      const [rows, offers, certs, payments] = await Promise.all([listAll(client, "purchases"), listAll(client, "offers"), listAll(client, "certificates").catch(() => [] as Row[]), listAll(client, "payments")]);
      const taken = new Set((await listAll(client, "withdrawals")).map((w) => String(w["purchase_id"])));
      // Oldest first, as P5 S20m lists them.
      return rows.sort((a, b) => byNewest(b, a)).map((p) => purchaseOf(p, offers.find((o) => String(o["id"]) === String(p["offer_id"])), certs, taken, Date.now(), payments));
    },
    withdrawals: async (): Promise<WithdrawalView[]> => {
      const [rows, purchases, offers] = await Promise.all([listAll(client, "withdrawals"), listAll(client, "purchases"), listAll(client, "offers")]);
      return rows.sort(byNewest).map((w) => {
        const p = purchases.find((x) => String(x["id"]) === String(w["purchase_id"]));
        return withdrawalOf(w, strOf(offers.find((o) => String(o["id"]) === String(p?.["offer_id"]))?.["title"]) ?? "");
      });
    },
    // S20s (LA26): the buyer's declaration, on their own purchase; the amount is the purchase's, never the page's.
    withdraw: async (purchaseId, name, language) => {
      const config = typeof bare.config === "function" ? await bare.config().catch(() => null) : null;
      const ref = refFor(config?.refs ?? {}, "purchases", "read") ?? "purchases";
      const legal = { ...(name === undefined || name.trim() === "" ? {} : { name: name.trim() }), ...(language === undefined ? {} : { language }) };
      await bare.payments.withdraw(ref, purchaseId, { legal }).catch((error: unknown) => {
        if (error instanceof PublicApiError && error.code === "PUBLIC_WITHDRAW_REFUSED") throw new WithdrawRefused(String(error.params["reason"] ?? ""));
        return rethrow(error);
      });
      const [rows, purchases, offers] = await Promise.all([listAll(client, "withdrawals"), listAll(client, "purchases"), listAll(client, "offers")]);
      const w = rows.find((x) => String(x["purchase_id"]) === purchaseId);
      if (w === undefined) throw new SignInError("other");
      const purchase = purchases.find((x) => String(x["id"]) === purchaseId);
      return withdrawalOf(w, strOf(offers.find((o) => String(o["id"]) === String(purchase?.["offer_id"]))?.["title"]) ?? "");
    },
    // Anybody's, with no session asked for: the row is Adminium's to number and stamp, and the page is told nothing else.
    withdrawNotice: async (notice, language, key) => {
      const row = await client.create<Row>("withdrawal_notices", { name: notice.name, order_ref: notice.contract, scope: "all", email: notice.email, language, client_key: key }).catch(tooMany);
      return { ...notice, number: strOf(row["number"]), receivedAt: strOf(row["received_at"]) ?? new Date().toISOString() };
    },
    cancelByForm: async (form, language) => {
      // Adminium knows a plan by its key and the person by its name. Words that name no plan are sent as typed: the school
      // is then asked to look, and nothing is guessed.
      const plans = form.contract === "" ? [] : await listAll(client, "membership_plans").catch(() => [] as Row[]);
      const plan = form.contract === "" ? null : (planNamed(form.contract, plans) ?? form.contract);
      const receipt = await client.memberships
        .cancelForm({ kind: form.kind, name: form.name, email: form.email, locale: language, ...(form.reason === null ? {} : { reason: form.reason }), ...(plan === null ? {} : { plan }), ...(form.endsOn === null ? {} : { endsOn: form.endsOn }) })
        .catch(tooMany);
      return { ...form, receivedAt: receipt.receivedAt, sentTo: receipt.sentTo };
    },
    invoices: () => myInvoices(client),
    billing: async () => {
      // The Fees part's own entry says whether the school makes invoices at all.
      if (refFor((await client.config()).refs, "fee_invoices", "read") === undefined) return null;
      const row = (await client.list<Row>("people", { limit: 1 })).data[0];
      return row === undefined ? null : billingOf(row);
    },
    saveBilling: async (billing) => {
      const id = (await client.list<Row>("people", { limit: 1 })).data[0]?.["id"];
      if (id === undefined) throw new SignInError("other");
      await client.update("people#details", String(id), billingRow(billing));
    },
    invoicePaper: (invoice, locale) => invoicePaper(client, raw, invoice, locale),
    // D49: the link's name, read by its code alone (the code opens only its own row); the click kept only on Allow.
    referrer: async (code) => (await linkOf(code))?.name ?? null,
    allowReferral: async (code) => {
      const link = await linkOf(code);
      if (link === null) return;
      // The visitor's own when they are signed in; a stranger's click otherwise, and theirs at checkout.
      await client.create<Row>("referrals#click", { affiliate_id: link.id }).catch(rethrow);
      setReferralCookie(link.id);
    },
    legal: async () => {
      const l = await client.legal();
      const texts: LegalShelf["texts"] = {};
      for (const [from, to] of [["legal_notice", "notice"], ["privacy", "privacy"], ["terms", "terms"], ["withdrawal_info", "withdrawal"], ["accessibility", "accessibility"]] as const) {
        const x = l.texts[from];
        if (x !== undefined && written(x.body)) texts[to] = { body: x.body, language: x.language ?? null };
      }
      return { version: l.version, publishedAt: l.publishedAt, texts };
    },
    accountRoles: async () => ({ team: (await listAll(client, "seats").catch(() => [] as Row[])).length > 0, affiliate: (await listAll(client, "affiliates")).some((a) => a["state"] === "active") }),
    saveTax: async (d) => {
      const aff = (await listAll(client, "affiliates")).find((a) => a["state"] === "active");
      if (aff === undefined) return;
      await client.update("affiliates", String(aff["id"]), { tax_name: d.name.trim(), tax_country: d.country.trim().toUpperCase(), tax_id: d.id.trim(), tax_address: d.address.trim(), tax_business: d.business }).catch(rethrow);
    },
    referrals: async (): Promise<ReferralsView | null> => {
      const aff = (await listAll(client, "affiliates")).find((a) => a["state"] === "active");
      if (aff === undefined) return null;
      const [lines, earned] = await Promise.all([listAll(client, "referrals"), earnedLines(bare, client)]);
      const refusal = (r: Row) => ({ id: String(r["id"]), on: String(r["created_at"]), own: true, title: null, amount: null, payableFrom: null, why: strOf(r["refused_why"]) });
      return {
        link: referralLink(String(aff["code"])),
        // With Earnings' read of their own lines (LA54): each line Earnings wrote for their payee, with its amount and
        // the day it is payable, beside the referrals that earned nothing. Without it, the referrals alone, no amounts.
        lines:
          earned === null
            ? lines
                .filter((r) => r["state"] !== "clicked")
                .sort(byNewest)
                .map((r) => (r["state"] === "refused" ? refusal(r) : { id: String(r["id"]), on: String(r["created_at"]), own: false, title: null, amount: null, payableFrom: strOf(r["payable_at"]), why: null }))
            : [
                ...lines.filter((r) => r["state"] === "refused").map(refusal),
                ...earned
                  .filter((l) => l["kind"] !== "payout")
                  .map((l) => ({ id: `e${String(l["id"])}`, on: noonOf(l["on"]), own: false, title: strOf(l["label"]), amount: Number(l["amount"]), payableFrom: l["payable_on"] == null ? null : noonOf(l["payable_on"]), why: null })),
              ].sort((x, y) => y.on.localeCompare(x.on)),
        taxGiven: aff["tax_data_at"] != null,
        tax: { name: strOf(aff["tax_name"]) ?? "", country: strOf(aff["tax_country"]) ?? "", id: strOf(aff["tax_id"]) ?? "", address: strOf(aff["tax_address"]) ?? "", business: aff["tax_business"] === true },
      };
    },
    joinPlan: async (planId, lang, consent) => {
      // The terms the learner accepted are the version the school publishes now, read as Join is pressed.
      const { version } = await client.legal();
      const started = await client.memberships.start({ plan: planId, way: "provider", locale: lang, legal: { version: String(version), earlyStart: consent.earlyStart } });
      return started.next === "page" ? started.url : null;
    },
    joinWaitingList: async (courseId, classId) => {
      await client.create("waiting_list", { course_id: courseId, class_id: classId });
    },
    // Results (slice 6): the learner's released marks with their items and categories, and their report cards, are served.
    grades: async (): Promise<CourseGrades[]> => {
      const [grades, items, cats, courses] = await Promise.all([listAll(client, "grades"), listAll(client, "grade_items"), listAll(client, "grade_categories"), listAll(client, "courses")]);
      const ids = [...new Set(items.map((i) => String(i["course_id"])))];
      return ids.map((courseId) => {
        const course = courses.find((c) => String(c["id"]) === courseId);
        const mineCats = cats.filter((c) => String(c["course_id"]) === courseId).sort((x, y) => numOf(x["position"]) - numOf(y["position"]));
        return {
          courseId,
          title: strOf(course?.["title"]) ?? "",
          scale: scaleOf(course?.["grade_scale"]),
          passMark: decOf(course?.["pass_mark"]),
          categories: mineCats.map((c) => ({ name: strOf(c["name"]) ?? "", weight: decOf(c["weight"]) })),
          // Only marked items are reachable (through their grade): an item not marked yet is not listed here.
          items: items
            .filter((i) => String(i["course_id"]) === courseId)
            .sort((x, y) => numOf(x["position"]) - numOf(y["position"]))
            .map((i) => {
              const g = grades.find((x) => String(x["grade_item_id"]) === String(i["id"]));
              return { id: String(i["id"]), title: strOf(i["title"]) ?? "", category: strOf(mineCats.find((c) => String(c["id"]) === String(i["category_id"]))?.["name"]), mark: decOf(g?.["mark"]), outOf: decOf(i["out_of"]), comment: strOf(g?.["comment"]) };
            }),
          waiting: [],
        };
      });
    },
    reportCards: async (): Promise<ReportCardView[]> => {
      const [cards, lines] = await Promise.all([listAll(client, "report_cards"), listAll(client, "report_card_lines")]);
      return cards
        .sort((x, y) => String(y["published_at"]).localeCompare(String(x["published_at"])))
        .map((r) => ({
          id: String(r["id"]),
          title: strOf(r["title"]) ?? "",
          className: null,
          scale: scaleOf(r["scale"]),
          passMark: decOf(r["pass_mark"]),
          lines: lines
            .filter((l) => String(l["report_card_id"]) === String(r["id"]))
            .sort((x, y) => numOf(x["position"]) - numOf(y["position"]))
            .map((l) => ({ area: strOf(l["area"]) ?? "", mark: decOf(l["mark"]), comment: strOf(l["comment"]) })),
          attendance: decOf(r["attendance"]),
          comment: strOf(r["comment"]),
          outcome: strOf(r["outcome"]),
          teacher: null,
          publishedAt: strOf(r["published_at"]),
        }));
    },
    // S22: the code unlocks one certificate for anyone; the name waits on its formula column (D53).
    checkCertificate: async (code): Promise<CertificateCheck | null> => {
      const { data } = await client.list("certificates#check", { code: code.trim().toUpperCase(), limit: 1 });
      const c = (data as Row[])[0];
      if (c === undefined) return null;
      const course = c["course_id"] == null ? undefined : (await listAll(client, "courses")).find((x) => String(x["id"]) === String(c["course_id"]));
      // D53 (LA52): the holder's initials, or their full name if they chose it, as Adminium keeps it on the certificate.
      const name = strOf(c["holder_name"]);
      const initials = name !== null && /^(\p{Lu}\.\s?)+$/u.test(name);
      return { title: strOf(c["title"]) ?? "", courseTitle: strOf(course?.["title"]), issuedOn: String(c["issued_on"]), expiresOn: strOf(c["expires_on"]), revokedAt: strOf(c["revoked_at"]), name, initials };
    },
    certificates: async () => {
      if ((await client.signedInAs()) === null) return [];
      return (await listAll(client, "certificates")).map((c) => ({
        courseId: c["course_id"] === null || c["course_id"] === undefined ? null : String(c["course_id"]),
        title: typeof c["title"] === "string" ? c["title"] : "",
        holder: strOf(c["holder_name"]) ?? "",
        issuedOn: String(c["issued_on"] ?? ""),
        code: typeof c["code"] === "string" ? c["code"] : null,
        revoked: c["revoked_at"] !== null && c["revoked_at"] !== undefined,
        expiresOn: strOf(c["expires_on"]),
        revokedAt: strOf(c["revoked_at"]),
        revokedReason: strOf(c["revoked_reason"]),
      }));
    },
    // Messages with the school are the learner's own rows: served today.
    conversations: async (): Promise<Conversation[]> => {
      if ((await client.signedInAs()) === null) return [];
      const [conversations, messages] = await Promise.all([listAll(client, "conversations"), listAll(client, "conversation_messages")]);
      return conversations
        .map((c) => {
          const own = messages.filter((m) => String(m["conversation_id"]) === String(c["id"])).sort((a, b) => String(a["created_at"]).localeCompare(String(b["created_at"])));
          return {
            id: String(c["id"]),
            subject: typeof c["subject"] === "string" ? c["subject"] : "",
            // Staff are named by their sign-in, which the public side never reads: the school speaks as one.
            with: null,
            open: c["state"] !== "closed",
            copiesGuardian: c["copies_guardian"] === true,
            messages: own.map((m) => ({ id: String(m["id"]), mine: m["from"] !== "staff", by: null, body: typeof m["body"] === "string" ? m["body"] : "", at: String(m["created_at"] ?? ""), read: m["read_at"] != null })),
          };
        })
        .sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));
    },
    sendMessage: async (conversationId, body) => {
      await client.create("conversation_messages", { conversation_id: conversationId, body });
    },
    startConversation: async (subject, courseId, body) => {
      const made = await client.create<Row>("conversations", { subject, ...(courseId === null ? {} : { course_id: courseId }) });
      const id = String(made["id"] ?? "");
      await client.create("conversation_messages", { conversation_id: id, body });
      return id;
    },
    // A quiz's questions, clock and score are the quiz door's (LA4, with Forms' quiz forms: CR-FORMS).
    askExtension: async (assignmentId, until) => {
      await client.create("extensions", { assignment_id: assignmentId, until });
    },
    ...liveQuiz(client, raw),
    enrol: async (req): Promise<EnrolDone> => {
      const config = typeof bare.config === "function" ? await bare.config().catch(() => null) : null;
      const refs = config?.refs ?? {};
      const createOf = (table: string) => Object.entries(refs).find(([ref, r]) => new RegExp(`${table}(_[a-z0-9]+)*$`).test(ref) && r.actions.includes("create"))?.[0] ?? table;
      // The purchase door (S5): the purchase is made at the offer's price and paid on the pay page; paid, it opens.
      // In parts (D36) the course is a membership of as many periods as parts: the plan that sells it so, joined on
      // Adminium's page; each part is a period paid as its own, the course opens with the first and pauses on a missed one.
      if (req.way === "buy") {
        const offer = (await listAll(client, "offers")).find((o) => String(o["id"]) === req.offerId);
        if (req.parts) {
          const parts = Number(offer?.["parts"] ?? 1);
          const plan = (await listAll(client, "membership_plans")).find((p) => String(p["parts_course_id"] ?? "") === String(offer?.["course_id"] ?? "-") && Number(p["max_periods"] ?? parts) === parts);
          if (plan === undefined) throw new WaitingDoor(["parts"]);
          const { version } = await client.legal();
          const started = await client.memberships.start({ plan: String(plan["id"]), way: "provider", locale: req.lang ?? "en-US", legal: { version: String(version), earlyStart: req.startNow } }).catch(rethrow);
          if (started.next !== "page" || started.url === null) throw new WaitingDoor(["parts"]);
          return { kind: "page", url: started.url };
        }
        const buy = createOf("purchases");
        // The legal texts the page showed, where the install keeps a version for this ref (none published: none sent).
        const legal = config?.legal;
        const column = legal?.legalVersion?.[buy];
        const shown = column !== undefined && legal?.version != null ? { [column]: String(legal.version) } : {};
        const startNow = req.startNow ? { start_now: offer?.["kind"] === "recorded" || offer?.["kind"] === undefined ? "digital" : "service" } : {};
        // The click this browser came through (D49): the buyer's own for the link they allowed, kept now if it was a
        // stranger's then; never one through their own link.
        const click = await myClick(referralCookie());
        const made = await bare.create<Row>(buy, { offer_id: req.offerId, ...shown, ...startNow, ...(click === null ? {} : { referral_id: click }) }).catch(rethrow);
        const { payUrl } = await bare.payments.start(refFor(refs, "purchases", "read") ?? "purchases", String(made["id"])).catch(rethrow);
        return { kind: "page", url: payUrl };
      }
      // A minor asks a guardian (D39): nothing is charged; the guardian's yes makes their purchase, which they pay.
      if (req.way === "guardian") {
        await bare.create(createOf("approvals"), { offer_id: req.offerId }).catch(rethrow);
        return { kind: "asked", guardian: "" };
      }
      // Free, or by a credit of the learner's own membership: Adminium writes the enrolment through the enrol door of
      // the entry that reads their enrolments (LA36), so the course opens by the gate's own source.
      const ref = refFor(refs, "enrolments", "read") ?? "enrolments";
      // A plan that opens the course (LA60) writes it as the membership's, which keeps it open only while it is current.
      const input = req.way === "credit" ? { way: "credit" as const, membership: req.membershipId } : req.way === "membership" ? { way: "membership" as const, membership: req.membershipId } : { way: "free" as const };
      await bare.enrol(ref, req.courseId, input).catch(rethrow);
      return { kind: "opened", courseId: req.courseId };
    },
    ...doors,
    // A course's talk, rooms and work, held through the course (LA35).
    posts: talk.posts,
    ask: talk.ask,
    reply: talk.reply,
    report: talk.report,
    rooms: talk.rooms,
    postToRoom: talk.postToRoom,
    askLive: talk.askLive,
    workList: talk.workList,
    work: talk.work,
    saveDraft: talk.saveDraft,
    handIn: talk.handIn,
    peerReview: talk.peerReview,
    sendFeedback: talk.sendFeedback,
    // S7b, S15: the sessions of the learner's classes, and the work due in the window (LA35).
    agenda: async (from, to) => {
      const [week, work] = await Promise.all([doors.agenda(from, to), talk.workItems().catch(() => [])]);
      const due = work.filter((i) => i.dueAt >= from && i.dueAt.slice(0, 10) <= to.slice(0, 10));
      const when = (i: (typeof week.items)[number]) => (i.kind === "session" ? i.startsAt : i.dueAt);
      return { ...week, items: [...week.items, ...due].sort((a, b) => when(a).localeCompare(when(b))) };
    },
  };
}
