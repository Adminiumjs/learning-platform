/**
 * THE SCHOOL'S CURRENCY STAYS WHILE IT IS PAID IN, ON A BUILT ADMINIUM, ON EVERY ENGINE.
 *
 * A membership, and a course paid in parts, is paid in the currency it was sold in. Adminium compares each payment with
 * the school's settings, so a school that moves to another currency meanwhile is paid, and the payment is not written
 * down. A school on 0.2.7 is updated in place; from then on Adminium's own page of the settings has no currency on it, and
 * "Set up" keeps the one the school has while a membership runs, is being signed up for, or has lapsed.
 *
 * Runs where `contract.test.ts` runs; four ports from `CURRENCY_PORT_BASE` (5291).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { saveStep, type StepInput } from "../screens/staff/SetUp.tsx";
import type { Row, StaffPort } from "../staff/port.ts";
import { appBundle, ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { insertRaw } from "../testing/rawRows.ts";
import { releasedApp } from "../testing/released.ts";
import { ADMIN, installTessera, KEY, ZONE, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CURRENCY_PORT_BASE"] ?? 5291);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const FROM = "0.2.7";
const t = translator("en-US");

describe.skipIf(why !== null)(`the school's currency on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      const database = `lp_currency_${engine}${SUFFIX}`;
      let at: Tessera;
      let owner: StaffPort;
      /** The school's settings; none before "Set up" was left once, or once the sample is taken out. */
      const school = async (): Promise<Row | null> => (await owner.rows("settings"))[0] ?? null;
      /** Step 2 of "Set up", left with this currency and this name typed. */
      const leaves = async (currency: string, name: string): Promise<unknown> => {
        const settings = await school();
        const form: StepInput["form"] = { name, country: "PT", zone: ZONE, currency, minimumAge: "16", ageOfMajority: "18", signUp: "anybody" };
        return saveStep(owner, 2, { parts: owner.modules(), form, course: { title: "", kind: "recorded", way: "free" }, settings, made: null }, t);
      };
      /** The fields of Adminium's own page of the school's settings. */
      const fields = async (): Promise<string[]> => {
        const { data: pages } = ok(await at.owner.get<{ data: { id: string; title: unknown }[] }>("/api/v1/pages"));
        const page = pages.find((p) => JSON.stringify(p.title).includes("School settings"))!;
        const drawn = JSON.stringify(ok(await at.owner.get(`/api/v1/pages/${page.id}`)));
        return ["school_name", "zone", "currency", "minimum_age"].filter((c) => drawn.includes(`"column":"${c}"`));
      };
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, database, { app: await releasedApp(FROM) });
        owner = await at.port("owner");
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it(`updates ${FROM} in place: the settings and the memberships stay, and Adminium's own page has no currency on it`, async () => {
        expect(await fields()).toEqual(["school_name", "zone", "currency", "minimum_age"]);
        const kept = async () => [(await school())!["currency"], (await owner.rows("memberships")).map((m) => [m["id"], m["status"], m["paid_through"]])];
        const before = await kept();
        const next = appBundle();
        expect([200, 201]).toContain((await at.owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(next.integrity)}`, next.buffer)).status);
        const updated = await at.owner.post<{ from: string; to: string }>(`/api/v1/apps/${KEY}/update`, { publicWider: true, publicAccess: true });
        expect(updated.status, JSON.stringify(updated.body).slice(0, 2_000)).toBe(200);
        expect([updated.body.from, updated.body.to]).toEqual([FROM, next.version]);
        await at.owner.signIn(ADMIN.email, ADMIN.password);
        owner = await at.port("owner");
        expect(await kept()).toEqual(before);
        expect(await fields()).toEqual(["school_name", "zone", "minimum_age"]);
      }, 400_000);

      it("keeps the currency while memberships run: nothing of the step is saved with another, everything with the same", async () => {
        const before = await school();
        await expect(leaves("GBP", "Another name")).rejects.toThrow("So it stays EUR.");
        expect(await school()).toEqual(before);
        await leaves("EUR", "Tessera Lisboa");
        expect(await school()).toMatchObject({ currency: "EUR", school_name: "Tessera Lisboa" });
      }, 60_000);

      it("lets a school nobody pays choose, and holds it again for a sign-up under way and for one that lapsed", async () => {
        ok(await at.owner.post(`/api/v1/apps/${KEY}/sample-data/remove-plan`));
        ok(await at.owner.post(`/api/v1/apps/${KEY}/sample-data/remove`, { keepChanged: false }));
        await until(async () => (ok(await at.owner.get<{ loaded: boolean }>(`/api/v1/apps/${KEY}/sample-data`)).loaded ? undefined : true), "the sample to be removed", 300_000, 2_000);
        for (const m of await owner.rows("memberships")) expect(m["status"]).toBe("ended");
        await leaves("GBP", "Tessera London");
        expect((await school())!["currency"]).toBe("GBP");
        const person = await owner.create("people", { name: "Nora Kay", email: `nora.${engine}@tessera-learners.dev` });
        const plan = await owner.create("membership_plans", { name: "Library", price: 19, period: "month" });
        const table = (status: string) => insertRaw(engine, PORT_BASE, database, "learning_platform_memberships", { person_id: Number(person["id"]), plan_id: Number(plan["id"]), email: String(person["email"]), status, joined_at: "2026-09-01 09:00:00" });
        await table("ended");
        await leaves("USD", "Tessera Boston");
        await table("lapsed");
        await expect(leaves("EUR", "Tessera Lisboa")).rejects.toThrow("So it stays USD.");
        await table("pending");
        await expect(leaves("EUR", "Tessera Lisboa")).rejects.toThrow("So it stays USD.");
        expect(await school()).toMatchObject({ currency: "USD", school_name: "Tessera Boston" });
      }, 400_000);
    });
  });
});
