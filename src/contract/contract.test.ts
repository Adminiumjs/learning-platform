/**
 * LEARNING PLATFORM'S CONTRACT WITH ADMINIUM, ON EVERY ENGINE (plan 92 T13 slice 10).
 *
 * This repo's own `manifest.json` and sample, installed on a BUILT Adminium on SQLite, Postgres and MySQL:
 *
 *   1. the plan: installable, with the add-ons it suggests offered and none of them needed;
 *   2. the install from nothing (0.1.0 was never released: D1), every table made, no rule skipped;
 *   3. the sample, Tessera Languages, added: every table holds the rows the bundle has, the codes Adminium hands
 *      out handed out (a purchase's `PU-`, a certificate's `CRT-`), and every enrolment's writer one of the four;
 *   4. strangers: no one signed out reads a staff table, or a learner's own rows without a claim;
 *   5. the update to the next version with nothing changed: every row as it was;
 *   6. the sample removed: the school is empty again.
 *
 * It runs where an Adminium checkout with its built server and dashboard is (`ADMINIUM_REPO`) and says why it skipped
 * when it is not; `ADMINIUM_REQUIRE_CONTRACT=1` makes that a failure. Postgres and MySQL run with `TEST_POSTGRES_URL` /
 * `TEST_MYSQL_URL`. It takes four ports from `CONTRACT_PORT_BASE` (4961).
 */
import { readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildSample } from "../data/sample.ts";
import { appBundle, boot, Caller, ENGINES, missing, ok, serverVersion, until, type Engine, type Server } from "../testing/contract-harness.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 4961);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const KEY = "learning-platform";
const PREFIX = "learning_platform_";

const sample = buildSample();
// Every table but the Fees part's: they are built on the Invoices shape, and this install brings no Invoices.
const TABLES = (JSON.parse(readFileSync(new URL("../../manifest.json", import.meta.url), "utf8")) as { requiredSchema: { tables: { module?: string }[] } }).requiredSchema.tables.filter((t) => t.module !== "fees").length;
const sampleCounts = Object.fromEntries(sample.tables.map((t) => [t.ref, t.rows.length]));

interface Install {
  server: Server;
  staff: Caller;
  connectionId: string;
  tableIds: Record<string, string>;
}

async function start(engine: Engine, port: number, database: string): Promise<Install> {
  const server = await boot(engine, port, database);
  const staff = new Caller(server.base, { origin: server.base });
  await staff.signIn(ADMIN.email, ADMIN.password);
  const connections = ok(await staff.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections"));
  const connectionId = connections.connections.find((c) => c.name === "northwind")!.id;
  // The school's clock and currency, as the sample school keeps them.
  ok(await staff.patch(`/api/v1/connections/${connectionId}`, { timezone: "Europe/Lisbon", currency: "EUR" }));
  return { server, staff, connectionId, tableIds: {} };
}

async function upload(staff: Caller, bundle: { buffer: Buffer; integrity: string }): Promise<void> {
  const reply = await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer);
  expect([200, 201], JSON.stringify(reply.body).slice(0, 800)).toContain(reply.status);
}

async function tablesOf(at: Install): Promise<void> {
  const schema = ok(await at.staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${at.connectionId}/schema`));
  at.tableIds = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX)).map((t) => [t.name.slice(PREFIX.length), t.id]));
}

const data = (at: Install, ref: string) => `/api/v1/data/${at.connectionId}/${encodeURIComponent(at.tableIds[ref]!)}`;

async function rows(at: Install, ref: string, caller: Caller = at.staff): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = ok(await caller.get<{ data: Record<string, unknown>[] }>(`${data(at, ref)}?limit=200&offset=${String(offset)}`)).data;
    out.push(...page);
    if (page.length < 200) return out;
  }
}

async function counts(at: Install): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const ref of Object.keys(at.tableIds).sort()) out[ref] = (await rows(at, ref)).length;
  return out;
}

describe.skipIf(why !== null)(`the contract with a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Install;
      let before: Record<string, number> = {};

      beforeAll(async () => {
        at = await start(engine, PORT_BASE, `lp_contract_${engine}${SUFFIX}`);
      }, 240_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("plans the install: installable, the suggested add-ons offered and none needed", async () => {
        const app = appBundle();
        await upload(at.staff, app);
        const plan = ok(await at.staff.post<{ plan: { installable: boolean; addOns: { key: string; need: string; action: string | null }[] } }>("/api/v1/apps/plan", { key: app.key, version: app.version, connectionId: at.connectionId })).plan;
        expect(plan.installable).toBe(true);
        for (const addOn of plan.addOns) expect(addOn.need, addOn.key).not.toBe("requires");
      }, 120_000);

      it("installs from nothing: every table made (the Fees part's left out without Invoices), no rule skipped", async () => {
        const app = appBundle();
        const body = { key: app.key, version: app.version, connectionId: at.connectionId };
        const plan = ok(await at.staff.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body)).plan;
        const installed = ok(await at.staff.post<{ rules: { skipped: unknown[] }; schema: { created: string[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum }), 200);
        expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
        await tablesOf(at);
        expect(Object.keys(at.tableIds).length).toBe(TABLES);
      }, 240_000);

      it("adds Tessera Languages: every table holds the bundle's rows, with Adminium's codes", async () => {
        const { jobId } = ok(await at.staff.post<{ jobId: string }>(`/api/v1/apps/${KEY}/sample-data`));
        // The add runs as a job: a refusal is its last error.
        const job = await until(async () => {
          const found = ok(await at.staff.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`)).data;
          return found.status === "succeeded" || found.status === "failed" ? found : undefined;
        }, "the sample to be added", 300_000, 2_000);
        expect(job.lastError ?? null, job.lastError).toBeNull();
        expect(ok(await at.staff.get<{ loaded: boolean }>(`/api/v1/apps/${KEY}/sample-data`)).loaded).toBe(true);
        before = await counts(at);
        for (const [ref, n] of Object.entries(before)) expect(n, ref).toBe(sampleCounts[ref] ?? 0);
        const purchases = await rows(at, "purchases");
        expect(purchases.every((p) => /^PU-[A-Z0-9]{6}$/.test(String(p["ref"])))).toBe(true);
        const certificates = await rows(at, "certificates");
        expect(certificates.map((c) => String(c["code"]).slice(0, 4))).toEqual(["CRT-", "CRT-"]);
        const writers = new Set((await rows(at, "enrolments")).map((e) => e["written_by"]));
        for (const w of writers) expect(["engine", "payments", "membership", "staff"]).toContain(w);
      }, 600_000);

      it("lets no stranger read a staff table, or a learner's rows without a claim", async () => {
        const stranger = new Caller(at.server.base);
        for (const ref of ["people", "enrolments", "guardian_links", "purchases", "grades"]) {
          expect((await stranger.get(`${data(at, ref)}?limit=1`)).status, ref).toBe(401);
        }
      }, 60_000);

      it("updates to the next version with nothing changed: every row as it was", async () => {
        const next = appBundle({ version: "0.2.10" });
        await upload(at.staff, next);
        const updated = await at.staff.post<{ from: string; to: string }>(`/api/v1/apps/${KEY}/update`, {});
        expect(updated.status, JSON.stringify(updated.body).slice(0, 800)).toBe(200);
        expect([updated.body.from, updated.body.to]).toEqual(["0.2.9", "0.2.10"]);
        expect(await counts(at)).toEqual(before);
      }, 300_000);

      it("removes the sample: the school is empty again", async () => {
        ok(await at.staff.post(`/api/v1/apps/${KEY}/sample-data/remove-plan`));
        ok(await at.staff.post(`/api/v1/apps/${KEY}/sample-data/remove`, { keepChanged: false }));
        await until(async () => (ok(await at.staff.get<{ loaded: boolean }>(`/api/v1/apps/${KEY}/sample-data`)).loaded ? undefined : true), "the sample to be removed", 300_000, 2_000);
        const after = await counts(at);
        for (const [ref, n] of Object.entries(after)) expect(n, ref).toBe(0);
      }, 600_000);
    });
  });
});
