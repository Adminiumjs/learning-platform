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
import { appBundle, boot, Caller, ok, until, type Bundle, type Engine, type Server } from "./contract-harness.ts";

export const KEY = "learning-platform";
export const ZONE = "Europe/Lisbon";
export const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };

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
  /** One more member of staff in the roles named. */
  another(label: string, roleNames: string[]): Promise<{ caller: Caller; port: () => Promise<StaffPort> }>;
}

/** An add-on packed for upload: its bundle, key and version. */
export interface PackedAddOn {
  buffer: Buffer;
  integrity: string;
  key: string;
  version: string;
}

export async function installTessera(engine: Engine, portBase: number, database: string, options: { addOns?: readonly PackedAddOn[]; env?: Record<string, string>; app?: Bundle } = {}): Promise<Tessera> {
  // A catalogue add-on uploaded by a test is run on a developer's trust (outside production only).
  const keys = (options.addOns ?? []).map((a) => a.key);
  const server = await boot(engine, portBase, database, { ...options.env, ...(keys.length === 0 ? {} : { ADMINIUM_ADD_ON_DEV_TRUST: keys.join(",") }) });
  // A set-up that fails stops its server: a later run must not find this one answering on its ports.
  try {
    return await setUp(server, engine, options);
  } catch (error) {
    await server.stop();
    throw error;
  }
}

async function setUp(server: Server, engine: Engine, options: { addOns?: readonly PackedAddOn[]; app?: Bundle }): Promise<Tessera> {
  const owner = new Caller(server.base, { origin: server.base });
  await owner.signIn(ADMIN.email, ADMIN.password);
  const connections = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections"));
  const connectionId = connections.connections.find((c) => c.name === "northwind")!.id;
  ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: "EUR" }));
  // Add-ons first (Forms, for its links): uploaded, then installed with the app as the plan offers them.
  for (const addOn of options.addOns ?? []) ok(await owner.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(addOn.integrity)}`, addOn.buffer));
  const choices = (options.addOns ?? []).map((a) => ({ key: a.key, version: a.version }));
  // This build, or the released one a test updates from.
  const app = options.app ?? appBundle();
  const uploaded = await owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
  expect([200, 201], JSON.stringify(uploaded.body).slice(0, 800)).toContain(uploaded.status);
  const body = { key: app.key, version: app.version, connectionId };
  const plan = ok(await owner.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", { ...body, ...(choices.length === 0 ? {} : { addOns: choices.map((c) => c.key) }) })).plan;
  ok(await owner.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, modules: { academy: true, school: true }, ...(choices.length === 0 ? {} : { addOns: choices }) }));
  // The sample, with its rows for each add-on installed beside it (Earnings' payees and rules, LA58).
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
    await caller.setUpSecondFactor(password);
    callers[key] = caller;
  }

  // One more member of staff, in a role Adminium names (a second teacher, say): signed in, second factor set.
  const another = async (label: string, roleNames: string[]): Promise<{ caller: Caller; port: () => Promise<StaffPort> }> => {
    const all = ok(await owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
    const email = `${label}.${engine}@tessera-staff.dev`;
    const invited = ok(await owner.post<{ invite: { token: string } }>("/api/v1/users", { email, name: `${label} ${engine}`, roleIds: roleNames.map((n) => all.find((r) => r.name === n)!.id) }), 201);
    const password = `${randomBytes(18).toString("base64url")}Aa1!`;
    ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
    const caller = new Caller(server.base, { origin: server.base });
    await caller.signInToScreens(email, password, KEY);
    await caller.setUpSecondFactor(password);
    return { caller, port: async () => portOf(caller) };
  };
  const portOf = async (caller: Caller): Promise<StaffPort> => {
    const config = parseStaffConfig(ok(await caller.get(`/apps/${KEY}/staff/surface-config.json`)));
    if (config === null) throw new Error("no staff config");
    const refresh = async () => parseStaffConfig(ok(await caller.get(`/apps/${KEY}/staff/surface-config.json`)))?.csrfToken ?? null;
    return liveStaff(config, refresh, caller.fetcher());
  };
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
  // T15a, T15b: the assistant signs in as Leonor Dias, B1 Evenings' assistant (E1r).
  const leonor = staffRows.find((s) => s["name"] === "Leonor Dias")!;
  await ownerPort.update("staff", leonor["id"], { user_id: (await port("assistant")).me().id });
  return { server, owner, connectionId, callers, port, another };
}
