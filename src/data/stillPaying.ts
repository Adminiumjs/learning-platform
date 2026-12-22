/**
 * Whether somebody still pays for a membership, their own or a child's, when
 * they ask to erase their account. The erasure signs them out for good, so a
 * membership that goes on charging would do so with no page left to cancel it.
 * The app looks before it sends anything, whatever the Adminium behind it: one
 * that refuses by itself (`PUBLIC_MEMBERSHIP_RUNNING`) says the same three
 * reasons, and is the second line.
 */
import type { PublicMembership, PublicMembershipPlan } from "@adminiumjs/public-client";

export interface StillPaying {
  /** `running`: cancel it first. `ends-later`: cancelled, and charged until `until`. `starting`: a payment left open. */
  reason: "running" | "ends-later" | "starting";
  until: string | null;
}

/** The erasure was not made: a membership they pay for goes on. */
export class StillPays extends Error {
  readonly paying: StillPaying;
  constructor(paying: StillPaying) {
    super(`still paying for a membership: ${paying.reason}`);
    this.paying = paying;
  }
}

/** The erasure was not made: the memberships could not be read just now. */
export class MembershipsUnread extends Error {
  constructor(cause: unknown) {
    super("the memberships could not be read", { cause });
  }
}

/** What this reads of a membership. The last two are told by Adminium 0.4.9 and later. */
export type HeldMembership = Pick<PublicMembership, "status" | "way" | "plan" | "paidThrough" | "trialEndsAt" | "endsAt" | "startedAt"> & { startsAt?: string | null; paidByOther?: boolean };
type TermPlan = Pick<PublicMembershipPlan, "key" | "period" | "periodCount" | "minimumPeriods">;

const DAY_MS = 86_400_000;

/** The instant `n` periods after another; a day its month has not is that month's last. */
export function after(iso: string, period: TermPlan["period"], n: number): number {
  const d = new Date(iso);
  if (period === "day" || period === "week") return d.getTime() + n * (period === "week" ? 7 : 1) * DAY_MS;
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n * (period === "year" ? 12 : 1));
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime();
}

/**
 * What stands in the way, or null. A trial without a card ends by itself, an
 * unpaid pay link charges nobody, what somebody else pays for is theirs to end,
 * and one cancelled for the end of its paid days asks for nothing more.
 */
export function stillPaying(list: readonly HeldMembership[], plans: readonly TermPlan[], now: number): StillPaying | null {
  const found: StillPaying[] = [];
  const later = (until: number) => {
    if (until > now) found.push({ reason: "ends-later", until: new Date(until).toISOString() });
  };
  for (const m of list) {
    if (m.status === "ended" || m.status === "lapsed" || m.way === "trial" || m.paidByOther === true) continue;
    if (m.status === "pending") {
      if (m.way === "provider") found.push({ reason: "starting", until: null });
      continue;
    }
    if (m.endsAt === null) {
      found.push({ reason: "running", until: null });
      continue;
    }
    const paid = Math.max(...[m.paidThrough, m.trialEndsAt].map((at) => (at === null ? 0 : Date.parse(at))));
    // Cancelled for a later day than it is paid to: charged at each renewal until then.
    if (m.status !== "cancelling" && Date.parse(m.endsAt) > paid) later(Date.parse(m.endsAt));
    else if (m.way === "provider") {
      // Cancelled inside a minimum term. Adminium names the paid days alone, so the term is worked out from the plan.
      const plan = plans.find((p) => p.key === m.plan);
      if (plan === undefined || (plan.minimumPeriods ?? 0) <= 0) continue;
      const until = after(m.startsAt ?? m.startedAt, plan.period, plan.minimumPeriods! * plan.periodCount);
      if (until - paid > DAY_MS) later(until);
    }
  }
  // What they can act on now is said first.
  return found.find((one) => one.reason === "running") ?? found.find((one) => one.reason === "starting") ?? found[0] ?? null;
}

/** Adminium's own refusal of the erasure in the same words; null for any other error. */
export function refusedStillPaying(error: unknown): StillPaying | null {
  const e = error as { code?: unknown; status?: unknown; params?: Record<string, unknown> } | null;
  if (e === null || typeof e !== "object") return null;
  const { reason, until } = e.params ?? {};
  const known = reason === "running" || reason === "ends-later" || reason === "starting";
  // A public client before 0.4.10 does not know the code and reports an unavailable server (a passing fault, by its
  // `isTransient`): the status and the reason come through as Adminium sent them, so they decide.
  if (e.code !== "PUBLIC_MEMBERSHIP_RUNNING" && !(e.status === 409 && known)) return null;
  // A reason this page does not know: a membership stands in the way, and the membership tab says which.
  return { reason: known ? reason : "running", until: typeof until === "string" && !Number.isNaN(Date.parse(until)) ? until : null };
}
