/**
 * The Tessera install the staff contracts share (plan 92 T16): the app installed with all three parts and the sample
 * added, and a member of staff in each role invited and signed in to the app's own screens, each with the staff port
 * the screens use (`liveStaff`), talking to the server through their own session.
 */
import { randomBytes } from "node:crypto";

import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { expect } from "vitest";

import { liveStaff } from "../staff/liveStaff.ts";
import type { StaffPort } from "../staff/port.ts";
import { appBundle, boot, Caller, ok, until, type Engine, type Server } from "./contract-harness.ts";

export const KEY = "learning-platform";
export const ZONE = "Europe/Lisbon";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };

/** The roles a member of staff is invited in, by the name Adminium gives them. */
export const STAFF_ROLE_NAMES = { office: "School office", finance: "Finance", head: "Head of school", instructor: "Open-teaching instructor", teacher: "Teacher", assistant: "Assistant" } as const;
export type StaffKey = keyof typeof STAFF_ROLE_NAMES;

export interface Tessera {
  server: Server;
  owner: Caller;
  connectionId: string;
  callers: Record<StaffKey | "owner", Caller>;
  /** A fresh staff port for a person, from their surface config as the server serves it now. */
  port(who: StaffKey | "owner"): Promise<StaffPort>;
}

export async function installTessera(engine: Engine, portBase: number, database: string): Promise<Tessera> {
  const server = await boot(engine, portBase, database);
  const owner = new Caller(server.base, { origin: server.base });
  await owner.signIn(ADMIN.email, ADMIN.password);
  const connections = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections"));
  const connectionId = connections.connections.find((c) => c.name === "northwind")!.id;
  ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: "EUR" }));
  const app = appBundle();
  const uploaded = await owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
  expect([200, 201], JSON.stringify(uploaded.body).slice(0, 800)).toContain(uploaded.status);
  const body = { key: app.key, version: app.version, connectionId };
  const plan = ok(await owner.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body)).plan;
  ok(await owner.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, modules: { academy: true, school: true } }));
  const { jobId } = ok(await owner.post<{ jobId: string }>(`/api/v1/apps/${KEY}/sample-data`));
  const job = await until(async () => {
    const found = ok(await owner.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`)).data;
    return found.status === "succeeded" || found.status === "failed" ? found : undefined;
  }, "the sample to be added", 300_000, 2_000);
  expect(job.lastError ?? null).toBeNull();

  const screensOwner = new Caller(server.base, { origin: server.base });
  await screensOwner.signInToScreens(ADMIN.email, ADMIN.password, KEY);
  const callers = { owner: screensOwner } as Record<StaffKey | "owner", Caller>;
  const roles = ok(await owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
  for (const [key, name] of Object.entries(STAFF_ROLE_NAMES) as [StaffKey, string][]) {
    const role = roles.find((r) => r.name === name);
    expect(role, name).toBeDefined();
    const email = `${key}.${engine}@tessera-staff.dev`;
    const invited = ok(await owner.post<{ invite: { token: string } }>("/api/v1/users", { email, name: `${name} ${engine}`, roleIds: [role!.id] }), 201);
    const password = `${randomBytes(18).toString("base64url")}Aa1!`;
    ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
    const caller = new Caller(server.base, { origin: server.base });
    await caller.signInToScreens(email, password, KEY);
    // Every staff role needs a second factor (LA23): until it is set up, the role grants nothing but the screens.
    expect((ok(await caller.get<{ secondFactorNeeded?: true }>(`/apps/${KEY}/staff/surface-config.json`)).secondFactorNeeded), key).toBe(true);
    await caller.setUpSecondFactor();
    callers[key] = caller;
  }

  const port = async (who: StaffKey | "owner"): Promise<StaffPort> => {
    const caller = callers[who];
    const config = parseStaffConfig(ok(await caller.get(`/apps/${KEY}/staff/surface-config.json`)));
    if (config === null) throw new Error(`no staff config for ${who}`);
    const refresh = async () => parseStaffConfig(ok(await caller.get(`/apps/${KEY}/staff/surface-config.json`)))?.csrfToken ?? null;
    return liveStaff(config, refresh, caller.fetcher());
  };
  // T18: the teacher signs in as Daniel Okafor (B1 Evenings), and the owner lists Daniel on Teen B1 too, so the teacher's
  // own rows (`belongs.ts`) hold a percent course and a 0–20 one.
  const ownerPort = await port("owner");
  const teacherId = (await port("teacher")).me().id;
  const staffRows = await ownerPort.rows("staff");
  const daniel = staffRows.find((s) => s["name"] === "Daniel Okafor")!;
  await ownerPort.update("staff", daniel["id"], { user_id: teacherId });
  const teenB1 = (await ownerPort.rows("courses")).find((c) => c["title"] === "Teen B1 — 2026/27")!;
  await ownerPort.create("course_staff", { course_id: teenB1["id"], staff_id: daniel["id"], role: "teacher", grades: true });
  // T15a: the assistant signs in as Leonor Dias, B1 Evenings' assistant (E1r).
  const leonor = staffRows.find((s) => s["name"] === "Leonor Dias")!;
  await ownerPort.update("staff", leonor["id"], { user_id: (await port("assistant")).me().id });
  return { server, owner, connectionId, callers, port };
}
