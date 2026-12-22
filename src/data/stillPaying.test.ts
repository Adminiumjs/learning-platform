/** Erasing an account: what stands in the way, and that the app sends nothing while something does. */
import { createPublicClient, PublicApiError, type PublicClient } from "@adminiumjs/public-client";
import { describe, expect, it, vi } from "vitest";

import { publicSource } from "./publicSource.ts";
import { after, MembershipsUnread, refusedStillPaying, stillPaying, StillPays, type HeldMembership } from "./stillPaying.ts";

const PAID = "2099-10-01T09:00:00.000Z";
const held = (more: Partial<HeldMembership> = {}): HeldMembership => ({ status: "active", way: "provider", plan: "1", paidThrough: PAID, trialEndsAt: null, endsAt: null, startedAt: "2099-09-01T09:00:00.000Z", ...more });
const plans = [{ key: "term", period: "month" as const, periodCount: 1, minimumPeriods: 6 }];
const of = (...list: Partial<HeldMembership>[]) => stillPaying(list.map(held), plans, Date.parse("2099-09-15T00:00:00Z"));
const running = { reason: "running", until: null };

describe("what stands in the way", () => {
  it("a membership that goes on, however it is paid, theirs or a child's", () => {
    expect(of({})).toEqual(running);
    expect(of({ way: "link" })).toEqual(running);
    for (const status of ["trialing", "past_due", "paused"] as const) expect(of({ status }), status).toEqual(running);
    expect(of({ status: "ended", endsAt: "2099-08-01T00:00:00.000Z" }, {})).toEqual(running);
  });
  it("one cancelled for a later day, or inside its minimum term", () => {
    expect(of({ endsAt: "2100-04-03T00:00:00.000Z" })).toEqual({ reason: "ends-later", until: "2100-04-03T00:00:00.000Z" });
    expect(of({ status: "cancelling", plan: "term", endsAt: PAID })).toEqual({ reason: "ends-later", until: "2100-03-01T09:00:00.000Z" });
  });
  it("a payment left open; one that runs is said before it", () => {
    expect(of({ status: "pending", paidThrough: null })).toEqual({ reason: "starting", until: null });
    expect(of({ status: "pending", paidThrough: null }, {})).toEqual(running);
  });
  it("nothing that asks for no more money", () => {
    expect(of()).toBeNull();
    expect(of({ status: "cancelling", endsAt: PAID }, { status: "cancelling", way: "link", plan: "term", endsAt: PAID }, { status: "ended", endsAt: PAID }, { status: "lapsed" }, { status: "pending", way: "link" }, { status: "trialing", way: "trial" }, { paidByOther: true })).toBeNull();
    expect(of({ status: "trialing", paidThrough: null, trialEndsAt: PAID, endsAt: PAID })).toBeNull();
  });
  it("counts a term's end on a month's last day where the month is shorter", () => {
    expect(new Date(after("2099-08-31T10:00:00.000Z", "month", 6)).toISOString()).toBe("2100-02-28T10:00:00.000Z");
    expect(new Date(after("2099-08-31T10:00:00.000Z", "week", 2)).toISOString()).toBe("2099-09-14T10:00:00.000Z");
  });
});

/** The refusal as Adminium sends it, read by the client this app ships. */
const refusing = (params: Record<string, unknown>): typeof fetch => async () =>
  new Response(JSON.stringify({ error: { code: "PUBLIC_MEMBERSHIP_RUNNING", message: "You still pay for a membership.", params } }), { status: 409, headers: { "content-type": "application/json" } });

/** A client that holds these memberships and answers the erasure so. */
function door(memberships: Partial<HeldMembership>[] | Error, answer: () => Promise<unknown> = async () => ({})) {
  const forget = vi.fn(answer);
  let ended: string | null = null;
  const client = {
    memberships: { mine: async () => (memberships instanceof Error ? Promise.reject(memberships) : { member: true, memberships: memberships.map(held) }), available: async () => ({ plans }) },
    forgetMe: forget,
    list: vi.fn(async () => ({ data: [] })),
    sessionEnded: () => ended,
  };
  return { port: publicSource(client as unknown as PublicClient), forget, client, end: (why: string) => (ended = why) };
}
const failure = async (p: Promise<unknown>) => p.then(() => null, (error: unknown) => error);

describe("erasing the account", () => {
  it("goes through with nothing in the way", async () => {
    const d = door([{ status: "ended", endsAt: "2099-01-01T00:00:00.000Z" }]);
    expect(await failure(d.port.forgetMe())).toBeNull();
    expect(d.forget).toHaveBeenCalledTimes(1);
  });
  it("is never sent while they pay, on any Adminium", async () => {
    for (const [one, reason] of [[{}, "running"], [{ endsAt: "2100-04-03T00:00:00.000Z" }, "ends-later"], [{ status: "pending", paidThrough: null }, "starting"]] as const) {
      const d = door([one]);
      expect(((await failure(d.port.forgetMe())) as StillPays).paying.reason).toBe(reason);
      expect(d.forget).not.toHaveBeenCalled();
    }
  });
  it("is never sent when the memberships cannot be read; an install without memberships has none", async () => {
    const unread = door(new PublicApiError("PUBLIC_NETWORK_UNAVAILABLE", 0, "offline"));
    expect(await failure(unread.port.forgetMe())).toBeInstanceOf(MembershipsUnread);
    expect(unread.forget).not.toHaveBeenCalled();
    const none = door(new PublicApiError("PUBLIC_REF_NOT_FOUND", 404, "No such resource."));
    expect(await failure(none.port.forgetMe())).toBeNull();
  });
  it("says Adminium's own refusal, and passes any other on", async () => {
    for (const params of [{ reason: "running" }, { reason: "ends-later", until: PAID }, { reason: "starting", until: PAID }]) {
      // Through the client itself: one that does not know the code gives it another name.
      const real = createPublicClient({ baseUrl: "http://127.0.0.1:1", publishableKey: "adm_pub_test", fetch: refusing(params) })!;
      expect(((await failure(door([], () => real.forgetMe()).port.forgetMe())) as StillPays).paying).toEqual({ until: null, ...params });
    }
    expect(refusedStillPaying({ code: "PUBLIC_UPSTREAM_UNAVAILABLE", status: 409, params: { reason: "window" } })).toBeNull();
    expect(refusedStillPaying({ code: "PUBLIC_UPSTREAM_UNAVAILABLE", status: 503 })).toBeNull();
    const stepUp = new PublicApiError("PUBLIC_CODE_STEP_UP", 403, "a fresh code");
    expect(await failure(door([], async () => Promise.reject(stepUp)).port.forgetMe())).toBe(stepUp);
    expect(refusedStillPaying({ code: "PUBLIC_MEMBERSHIP_RUNNING", params: { reason: "new" } })).toEqual(running);
    expect(refusedStillPaying(stepUp)).toBeNull();
  });
  it("with the answer lost, is done when the session says so, and otherwise not", async () => {
    const lost = new PublicApiError("PUBLIC_NETWORK_UNAVAILABLE", 0, "offline");
    const d = door([], async () => Promise.reject(lost));
    expect(await failure(d.port.forgetMe())).toBe(lost);
    d.end("forgotten");
    expect(await failure(d.port.forgetMe())).toBeNull();
  });
});
