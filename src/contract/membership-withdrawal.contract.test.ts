/**
 * WITHDRAWING FROM A MEMBERSHIP, ON EVERY ENGINE, AND AFTER AN UPDATE. A member keeps the right to withdraw for 14
 * days whatever their plan opens; one who asked to start at once pays for the days used. Until 0.2.2 a plan of
 * recorded courses ended that right at the first lesson opened. Here a school on that release has such a member, updates
 * to this build, and the member withdraws; then a member joins on this build and does the same.
 *
 * A recorded course paid in parts is a purchase of that course, not a membership to a library: it stays as it was.
 *
 * Every period is paid online, on Adminium's demo payment service, because a refund goes back through the service.
 * Runs where `contract.test.ts` runs; four ports from `WITHDRAWAL_PORT_BASE` (5101).
 */
import { createPublicClient, PublicApiError } from "@adminiumjs/public-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { publicSource } from "../data/publicSource.ts";
import { BILLING_WRITTEN } from "../manifest/tables/people.ts";
import { appBundle, ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { keepAs } from "../testing/keptMembership.ts";
import { openSchool, reachable, signIn, type Learner, type School } from "../testing/learners.ts";
import { payOnDemo } from "../testing/pay.ts";
import { releasedApp } from "../testing/released.ts";
import { ADMIN, installTessera, type Tessera } from "../testing/staffInstall.ts";
import type { Row, StaffPort } from "../staff/port.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["WITHDRAWAL_PORT_BASE"] ?? 5101);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
/** The release the school updates from: the last ones that ended the right (0.2.1, 0.2.2). */
const FROM = process.env["WITHDRAWAL_FROM"] ?? "0.2.2";
const DAY = 86_400_000;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const cents = (v: unknown) => Math.round(Number(v) * 100);

interface Settings {
  id: string;
  version: number;
  enabled?: boolean;
}
interface Period {
  id: string;
  state: string;
  startsAt: string | number;
  endsAt: string | number;
}
interface Joined {
  learner: Learner;
  id: string;
  attempt: string;
  price: number;
  courseId: string;
}

describe.skipIf(why !== null)(`withdrawing from a membership on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let owner: StaffPort;
      let school: School;
      let before: Joined;
      const names: string[] = [];

      const membershipSettings = async (): Promise<Settings> => ok(await at.owner.get<{ data: { tables: { settings: Settings }[] } }>("/api/v1/payments/memberships")).data.tables[0]!.settings;
      const switchOn = async () => {
        const settings = await membershipSettings();
        ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: settings.id, version: settings.version, change: { enabled: true, failedRule: "lock", ways: ["link"] } }));
      };
      const lessonsOf = async (learner: Learner, courseId: string) =>
        (await learner.client.list<Row>("lessons", { limit: 200 }).catch((e: unknown) => ((e as { status?: number }).status === 403 ? { data: [] as Row[] } : Promise.reject(e)))).data.filter((l) => str(l["course_id"]) === courseId);
      const courseId = async (title: string) => str((await owner.rows("courses")).find((c) => c["title"] === title)!["id"]);
      const planNamed = async (name: string) => (await owner.rows("membership_plans")).find((p) => p["name"] === name)!;
      const actionsOf = async (m: Joined) => (await m.learner.client.memberships.mine()).memberships.find((x) => x.id === m.id)!.actions;

      /** Somebody new joins a plan, asks to start at once, pays the first month online and opens a lesson. */
      const joinAndOpen = async (plan: Row, course: string, inParts = false): Promise<Joined> => {
        const learner = await signIn(at, school, await reachable(at, names.shift()!));
        const terms = await learner.client.legal();
        const started = await learner.client.memberships.start({ plan: str(plan["id"]), way: "link", legal: { version: String(terms.version), earlyStart: true } });
        const attempt = await payOnDemo(at.owner, started.url ?? (await learner.client.memberships.pay(started.id)).url!);
        const row = await until(async () => (await learner.port.memberships()).find((m) => m.id === started.id && m.current), "the membership current", 60_000, 1_000);
        // A course in parts is opened by its first part; a plan's course, by choosing it.
        if (!inParts) {
          const mine = (await owner.rows("memberships")).filter((m) => str(m["plan_id"]) === str(plan["id"])).at(-1)!;
          expect(await learner.port.enrol({ way: "membership", courseId: course, membershipId: str(mine["id"]) })).toEqual({ kind: "opened", courseId: course });
        }
        await until(async () => ((await lessonsOf(learner, course)).length > 0 ? true : undefined), "a lesson opened", 60_000, 1_000);
        return { learner, id: row.id, attempt, price: Number(plan["price"]), courseId: course };
      };

      /** The member withdraws from their own page: the unused days come back, the membership ends, its courses close. */
      const withdrawsWithAShareBack = async (m: Joined) => {
        const shown = (await m.learner.port.memberships()).find((x) => x.id === m.id)!;
        expect(Math.round((Date.parse(shown.withdrawUntil!) - Date.now()) / DAY), "offered for the 14 days").toBe(14);
        const period = ok(await at.owner.get<{ data: { periods: Period[] } }>(`/api/v1/payments/memberships/member?id=${encodeURIComponent(m.id)}`)).data.periods.find((p) => p.state === "paid")!;
        const [from, to] = [new Date(period.startsAt).getTime(), new Date(period.endsAt).getTime()];
        const days = Math.ceil((to - from) / DAY);
        const left = Math.floor((to - Date.now()) / DAY);
        expect(left).toBeLessThan(days);
        await m.learner.port.withdrawMembership(m.id);
        const back = await until(
          async () => ok(await at.owner.get<{ data: { rows: { kind: string; refs: { attempt: string }; amount: string; state: string }[] } }>("/api/v1/payments/activity")).data.rows.find((r) => r.kind === "refund" && r.refs.attempt === m.attempt),
          "the refund asked of the service",
          60_000,
          1_000,
        );
        expect([cents(back.amount), ["pending", "succeeded"].includes(back.state)], `${String(left)} of ${String(days)} days`).toEqual([Math.floor((cents(m.price) * left) / days), true]);
        expect((await m.learner.port.memberships()).find((x) => x.id === m.id)?.current ?? false).toBe(false);
        await until(async () => ((await lessonsOf(m.learner, m.courseId)).length === 0 ? true : undefined), "the course closed", 60_000, 1_000);
      };

      const refused = async (m: Joined) =>
        m.learner.client.memberships.withdraw(m.id).then(
          () => "withdrawn",
          (e: unknown) => (e instanceof PublicApiError ? str(e.params["reason"]) : str(e)),
        );

      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_withdraw_${engine}${SUFFIX}`, { app: await releasedApp(FROM) });
        owner = await at.port("owner");
        ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
        await switchOn();
        const open = await openSchool(at);
        // A rehearsal is seen by a browser signed in to Adminium.
        school = {
          key: open.key,
          fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
            const headers = new Headers(init.headers);
            for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
            return open.fetch(input, { ...init, headers });
          }) as typeof fetch,
        };
        const [people, enrolments, members] = await Promise.all(["people", "enrolments", "memberships"].map((t) => owner.rows(t)));
        const taken = new Set([...enrolments!, ...members!].map((r) => str(r["person_id"])));
        names.push(...people!.filter((p) => p["minor"] !== true && p["email"] != null && !taken.has(str(p["id"]))).map((p) => str(p["name"])));
        expect(names.length).toBeGreaterThanOrEqual(4);
      }, 900_000);

      afterAll(async () => {
        await at?.server.stop();
      });

      it(`on ${FROM}, a member of a recorded plan gave the right up with the first lesson`, async () => {
        before = await joinAndOpen(await planNamed("Library"), await courseId("Portuguese for Newcomers (A1)"));
        expect(await actionsOf(before)).not.toContain("withdraw");
        expect(await refused(before)).toBe("right-ended");
      }, 240_000);

      it("updates to this build: every plan keeps its rows, and memberships wait to be switched on again", async () => {
        const plans = await owner.rows("membership_plans");
        const next = appBundle({ version: "0.2.99" });
        expect([200, 201]).toContain((await at.owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(next.integrity)}`, next.buffer)).status);
        const plan = ok(await at.owner.post<{ plan: { checksum: string; installable: boolean; problems: unknown[]; publicAccess?: { endpoints: { ref: string; onUpdate?: string }[] } } }>("/api/v1/apps/plan", { key: next.key, version: next.version, connectionId: at.connectionId })).plan;
        expect([plan.installable, plan.problems], JSON.stringify(plan).slice(0, 2_000)).toEqual([true, []]);
        const update = (more: Record<string, unknown> = {}) =>
          at.owner.post<{ from: string; to: string; error?: { details?: { reason?: string; publicWider?: { columns: string[]; methods: string[]; rows: boolean }[] } } }>(`/api/v1/apps/${next.key}/update?connectionId=${encodeURIComponent(at.connectionId)}`, { planChecksum: plan.checksum, ...more });
        // The pages now say how long a course is kept, the school's own number, which visitors may read and
        // could not before, so the update asks its owner first. So are the details a person's invoices are made out to
        // (0.2.8): they read their own, and erasing an account deletes them. And how a lesson is finished, whether their own
        // is, whether a stranger may make an account, whether a course is paid for, and the name on a certificate. And a course
        // paid for again opens, whichever way its enrolment was made. The form that takes a withdrawal with no sign-in
        // (0.2.5) is a new endpoint: the check names it, and it is made when the owner allows the app's public access.
        const asked = await update();
        expect([asked.status, asked.body.error?.details?.reason]).toEqual([422, "PUBLIC_WIDER"]);
        expect(asked.body.error!.details!.publicWider!.map((w) => [w.columns, w.methods, w.rows])).toEqual([
          [["finish"], [], false],
          [["done", "finish", "minutes", "finish_now", "minutes_now"], [], false],
          [["sign_up", "keep_years"], [], false],
          [["came_by", ...BILLING_WRITTEN], [], true],
          [["purchase_open", "bought_since_shut", "bought_since_end"], [], false],
          [["holder_name"], [], false],
          [[], [], false],
        ]);
        expect(asked.body.error!.details!.publicWider!.at(-1)).toMatchObject({ table: "courses", changes: [{ kind: "who", word: "holds" }] });
        expect(plan.publicAccess!.endpoints.find((e) => e.ref.includes("withdrawal_notices")), JSON.stringify(plan.publicAccess).slice(0, 1_500)).toMatchObject({ onUpdate: "granted" });
        const updated = await update({ publicWider: true, publicAccess: true });
        expect(updated.status, JSON.stringify(updated.body).slice(0, 2_000)).toBe(200);
        expect([updated.body.from, updated.body.to]).toEqual([FROM, next.version]);
        await at.owner.signIn(ADMIN.email, ADMIN.password);
        owner = await at.port("owner");
        const after = await owner.rows("membership_plans");
        expect(after.map((p) => [str(p["id"]), p["name"], Number(p["price"])]).sort()).toEqual(plans.map((p) => [str(p["id"]), p["name"], Number(p["price"])]).sort());
        // The course in parts is known by its course's kind from the update on; a plan of many courses has none.
        expect(Object.fromEntries(after.map((p) => [p["name"], p["parts_kind"] ?? null]))).toEqual({ Library: null, "Work collection": null, "Pick 3": null, "B1 Evenings — Term 1 in 3 parts": "live_online" });
        // The lines written before the update say whose they are, so a hold on somebody keeps them (`record-classes.ts`).
        for (const [line, via, row, person] of [["conversation_messages", "conversation_id", "conversations", "person_id"], ["report_card_lines", "report_card_id", "report_cards", "person_id"]] as const) {
          const rows = new Map((await owner.rows(row)).map((r) => [str(r["id"]), str(r[person])]));
          const lines = await owner.rows(line);
          expect(lines.length, line).toBeGreaterThan(0);
          expect(lines.map((l) => str(l[person])), line).toEqual(lines.map((l) => rows.get(str(l[via]))));
        }
        // The form works at once on the school that updated.
        const notice = await publicSource(createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!).withdrawNotice({ name: "Nora Kay", contract: "Library", email: `nora.${engine}@tessera-learners.dev` }, "en-US", crypto.randomUUID());
        expect(notice.number).toMatch(/^WD-\d{4}$/);
        // What a membership sells changed, so Adminium asks whoever manages payments before it sells one again.
        expect((await membershipSettings()).enabled).toBe(false);
      }, 300_000);

      it("the member who had given the right up has it again, and is given back the unused days", async () => {
        expect(await actionsOf(before)).toContain("withdraw");
        await withdrawsWithAShareBack(before);
      }, 240_000);

      it("a member who joins on this build, starts at once and opens a lesson can withdraw the same way", async () => {
        await switchOn();
        const joined = await joinAndOpen(await planNamed("Library"), await courseId("Portuguese for Newcomers (A1)"));
        expect(await actionsOf(joined)).toContain("withdraw");
        await withdrawsWithAShareBack(joined);
        // Asked again, Adminium answers the same (from 0.4.12), and gives nothing back a second time.
        const refunds = async () => ok(await at.owner.get<{ data: { rows: { kind: string; refs: { attempt: string } }[] } }>("/api/v1/payments/activity")).data.rows.filter((r) => r.kind === "refund" && r.refs.attempt === joined.attempt).length;
        expect(await refunds()).toBe(1);
        expect(await refused(joined)).toBe("withdrawn");
        expect(await refunds()).toBe(1);
      }, 240_000);

      it("a member cancels by the form that needs no sign-in: the membership named ends with the time paid", async () => {
        const joined = await joinAndOpen(await planNamed("Library"), await courseId("Portuguese for Newcomers (A1)"));
        const me = (await joined.learner.port.me())!;
        // The form ends real memberships only, and this one was paid in a rehearsal.
        keepAs(PORT_BASE, joined.id, { mode: "live" });
        const stranger = publicSource(createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!);
        expect(await stranger.me()).toBeNull();
        await stranger.cancelByForm({ kind: "ordinary", reason: null, name: me.name!, email: me.email!, contract: "Library", endsOn: null }, "en-US");
        const record = async () => ok(await at.owner.get<{ data: { membership: { status: string; cancelAtPeriodEnd: boolean }; periods: Period[] } }>(`/api/v1/payments/memberships/member?id=${encodeURIComponent(joined.id)}`)).data;
        const ending = await until(async () => { const r = await record(); return r.membership.cancelAtPeriodEnd ? r : undefined; }, "the membership ending", 60_000, 2_000);
        // It runs to the end of the month that is paid, and its course stays open until then.
        expect(["ended", "pending"]).not.toContain(ending.membership.status);
        expect((await lessonsOf(joined.learner, joined.courseId)).length).toBeGreaterThan(0);
      }, 240_000);

      it("a recorded course paid in parts is still a purchase of that course: its right ends at the first lesson", async () => {
        const course = await courseId("Spanish Starter");
        const parts = await owner.create("membership_plans", { name: `Spanish Starter in 3 parts`, price: 15, period: "month", period_count: 1, covers: "collection", content_kind: "recorded", max_periods: 3, parts_course_id: course, active: true });
        await owner.create("plan_courses", { plan_id: parts["id"], course_id: course });
        expect((await planNamed("Spanish Starter in 3 parts"))["parts_kind"]).toBe("recorded");
        const joined = await joinAndOpen(parts, course, true);
        expect(await actionsOf(joined)).not.toContain("withdraw");
        expect(await refused(joined)).toBe("right-ended");
      }, 240_000);
    });
  });
});
