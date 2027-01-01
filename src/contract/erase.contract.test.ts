/**
 * ERASING ONE'S ACCOUNT WHILE PAYING FOR A MEMBERSHIP, as the learner, on every engine: the page sends nothing while one
 * runs, was cancelled for a later day, or waits for its payment, whatever the Adminium's version; one that refuses by
 * itself gives the same reason; everything of theirs stays, their session too; and once it is cancelled the erasure
 * goes through. The same for a guardian who pays for a child, on a copy of the app that lets one: its own manifest has no
 * payer. Runs where `contract.test.ts` runs; four ports from `ERASE_PORT_BASE` (5561).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { refusedStillPaying, StillPays } from "../data/stillPaying.ts";
import { ADMINIUM_REPO, appBundle, ENGINES, missing, ok, serverVersion } from "../testing/contract-harness.ts";
import { keepAs } from "../testing/keptMembership.ts";
import { openSchool, reachable, signIn, type School } from "../testing/learners.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["ERASE_PORT_BASE"] ?? 5561);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";

/** Whether the Adminium under test refuses the erasure itself; one before that leaves it to the page. */
const ROUTES = join(ADMINIUM_REPO, "apps", "server", "dist", "routes", "public", "index.js");
const REFUSES = existsSync(ROUTES) && readFileSync(ROUTES, "utf8").includes("PUBLIC_MEMBERSHIP_RUNNING");

const failure = async (p: Promise<unknown>): Promise<unknown> => p.then(() => null, (error: unknown) => error);

/** Somebody joins and pays at the desk in a rehearsal (no live service stands here), and it is kept as a real membership. */
async function joined(at: Tessera, school: School, email: string, key: string, child?: string): Promise<string> {
  ok(await at.owner.put("/api/v1/payments/rehearsal", { on: true }));
  const table = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!;
  ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["link"] } }));
  const rehearsing: School = {
    key: school.key,
    fetch: (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      for (const [k, v] of Object.entries(at.owner.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
      // The public client this app ships has no word for a child yet: said for it, as a later one sends it.
      const forChild = child !== undefined && String(input instanceof Request ? input.url : input).endsWith("/public/memberships/start");
      return school.fetch(input, { ...init, headers, ...(forChild ? { body: JSON.stringify({ ...(JSON.parse(String(init.body)) as object), for: child }) } : {}) });
    }) as typeof fetch,
  };
  const joining = await signIn(at, rehearsing, email);
  const plan = await (await at.port("owner")).create("membership_plans", { name: "Everything", price: 25, period: "month", period_count: 1, covers: "all", content_kind: "recorded", active: true });
  const terms = await joining.client.legal();
  const { id } = await joining.client.memberships.start({ plan: String(plan["id"]), way: "link", legal: { version: String(terms.version), earlyStart: false } });
  const record = ok(await at.owner.get<{ data: { periods: { id: string }[] } }>(`/api/v1/payments/memberships/member?id=${encodeURIComponent(id)}`)).data;
  ok(await at.owner.post("/api/v1/payments/memberships/action", { id, action: "desk-payment", periodId: record.periods[0]!.id, way: "cash", reference: "", key }));
  ok(await at.owner.put("/api/v1/payments/rehearsal", { on: false }));
  keepAs(PORT_BASE, id, { mode: "live" });
  return id;
}

/** This app with a guardian who may pay for a child, which its own manifest has no column for: tests only. */
const withPayer = () =>
  appBundle({
    edit: (manifest) => {
      const { requiredSchema, memberships } = manifest as { requiredSchema: { tables: { ref: string; columns: Record<string, unknown>[] }[] }; memberships: { members: string; member: Record<string, unknown>; startRequires?: unknown }[] };
      const columns = requiredSchema.tables.find((t) => t.ref === memberships[0]!.members)!.columns;
      columns.push({ ...columns.find((c) => c["ref"] === "person_id")!, ref: "payer_id", nullable: true });
      memberships[0]!.member["payer"] = "payer_id";
      // A minor joins no membership in this app, not even one a guardian pays for.
      delete memberships[0]!.startRequires;
    },
  });

describe.skipIf(why !== null)(`erasing an account on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let school: School;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_erase_${engine}${SUFFIX}`);
        school = await openSchool(at);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("is not made while they pay, says why and loses nothing, and is made once the membership is cancelled", async () => {
        const owner = await at.port("owner");
        const email = await reachable(at, "Joana Pires");
        const id = await joined(at, school, email, `erase${engine}0001`);

        // As anybody's own browser.
        const joana = await signIn(at, school, email);
        const person = String((await joana.port.me())!.id);
        const theirs = async () => JSON.stringify([(await owner.rows("people")).find((p) => String(p["id"]) === person), (await owner.rows("enrolments")).filter((e) => String(e["person_id"]) === person)]);
        const before = await theirs();

        const later = "2099-04-03T10:00:00.000Z";
        const opens = "2099-01-01T00:00:00.000Z";
        for (const [reason, values, until, told] of [
          ["running", null, null, null],
          ["ends-later", { ends_on: Date.parse(later) }, later, later],
          ["starting", { ends_on: null, status: "pending", way: "provider", provider: "demo", signup_ref: "open_signup", signup_expires_at: Date.parse(opens) }, null, opens],
        ] as const) {
          if (values !== null) keepAs(PORT_BASE, id, values);
          expect(await joana.port.stillPaying(), reason).toEqual({ reason, until });
          const refused = await failure(joana.port.forgetMe());
          expect(refused, reason).toBeInstanceOf(StillPays);
          expect((refused as StillPays).paying, reason).toEqual({ reason, until });
          // Sent all the same, Adminium refuses it with the same reason.
          if (REFUSES) expect(refusedStillPaying(await failure(joana.client.forgetMe())), reason).toEqual({ reason, until: told });
          expect(await theirs(), reason).toBe(before);
          expect((await joana.port.me())?.id, reason).toBe(person);
        }

        // Cancelled by the learner, a pay link asks for nothing more.
        keepAs(PORT_BASE, id, { status: "active", way: "link", provider: null, signup_ref: null, signup_expires_at: null });
        const mine = (await joana.port.memberships()).find((m) => m.id === id)!;
        expect(mine.can.cancel).toBe(true);
        await joana.port.cancelMembership(id, "en-US");
        expect(await joana.port.stillPaying()).toBeNull();
        await joana.port.forgetMe();
        expect(await joana.port.me().catch(() => null)).toBeNull();
        expect((await owner.rows("people")).find((p) => String(p["id"]) === person)!["email"] ?? null).toBeNull();
      }, 400_000);
    });

    describe.skipIf(!available || !REFUSES)(`on ${engine}, a child's membership`, () => {
      let at: Tessera;
      let school: School;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_erase_child_${engine}${SUFFIX}`, { app: withPayer() });
        school = await openSchool(at);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("keeps the guardian who pays for it, by the page and by Adminium, until they cancel it", async () => {
        const owner = await at.port("owner");
        const email = await reachable(at, "Carla Santos");
        const leo = String((await owner.rows("people")).find((p) => p["name"] === "Leo Santos")!["id"]);
        const id = await joined(at, school, email, `child${engine}0001`, leo);
        const carla = await signIn(at, school, email);
        const person = String((await carla.port.me())!.id);
        const row = async () => (await owner.rows("memberships")).find((m) => String(m["payer_id"]) === person)!;
        expect(String((await row())["person_id"])).toBe(leo);

        expect(await carla.port.stillPaying()).toEqual({ reason: "running", until: null });
        expect(await failure(carla.port.forgetMe())).toBeInstanceOf(StillPays);
        expect(refusedStillPaying(await failure(carla.client.forgetMe()))).toEqual({ reason: "running", until: null });
        expect((await carla.port.me())?.id).toBe(person);
        expect((await row())["status"]).toBe("active");

        await carla.port.cancelMembership(id, "en-US");
        expect(await carla.port.stillPaying()).toBeNull();
        await carla.port.forgetMe();
        const people = await owner.rows("people");
        expect(people.find((p) => String(p["id"]) === person)!["email"] ?? null).toBeNull();
        expect(people.find((p) => String(p["id"]) === leo)!["name"]).toBe("Leo Santos");
      }, 400_000);
    });
  });
});
