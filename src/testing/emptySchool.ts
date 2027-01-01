/**
 * A school that starts empty, on a built Adminium: the app installed without its sample, its first settings saved as
 * "Set up" saves them, the school's pages open. And a stranger on those pages: a browser of their own, with the port the
 * pages use, who reads their e-mail from the e2e server's mail sink. Tests only.
 */
import { randomBytes } from "node:crypto";
import { request } from "node:http";

import { createPublicClient, type PublicClient } from "@adminiumjs/public-client";
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";

import { named, rawDoors, type RawDoors } from "../data/doors.ts";
import { keepingFirstVisit, keptSession } from "../data/keptSession.ts";
import type { LearnerPort } from "../data/port.ts";
import { publicSource } from "../data/publicSource.ts";
import { translator } from "../i18n/index.tsx";
import { offerOf, waitingOffer, waysFormOf } from "../lib/courses.ts";
import { loadCourses, moveCourse, newCourse, saveWays } from "../screens/staff/Courses.tsx";
import { addLesson, addModule, loadOutline } from "../screens/staff/Outline.tsx";
import { saveStep, type StepInput } from "../screens/staff/SetUp.tsx";
import { liveStaff } from "../staff/liveStaff.ts";
import type { Row, StaffPort } from "../staff/port.ts";
import { appBundle, boot, Caller, ok, until, type Bundle, type Engine, type Server } from "./contract-harness.ts";
import { ADMIN, KEY, STAFF_ROLE_NAMES, ZONE, type StaffKey } from "./staffInstall.ts";

export interface EmptySchool {
  server: Server;
  owner: Caller;
  connectionId: string;
  /** The owner's staff port, as the app's own screens have it. */
  port(): Promise<StaffPort>;
  /** One member of staff in a role, signed in to the app's screens with their second factor. */
  staff(role: StaffKey): Promise<{ email: string; caller: Caller; port: () => Promise<StaffPort> }>;
  /** The owner signs in again, as after a week away. */
  signIn(): Promise<void>;
  /** Put this build in place of the release the school was installed from. */
  update(): Promise<void>;
  /** The publishable key the school's pages are served with. */
  key: string;
}

/** What "Set up" holds on its second step. */
export const SCHOOL: StepInput["form"] = { name: "Quay School", country: "PT", zone: ZONE, currency: "EUR", minimumAge: "16", ageOfMajority: "18", signUp: "anybody" };
const t = translator("en-US");
export const stepOf = (port: StaffPort, step: number, course: StepInput["course"] = { title: "", kind: "recorded", way: "free" }, form = SCHOOL): Promise<unknown> =>
  saveStep(port, step, { parts: port.modules(), form, course, settings: {}, made: null }, t);

const portOf = async (caller: Caller): Promise<StaffPort> => {
  const config = async () => parseStaffConfig(ok(await caller.get(`/apps/${KEY}/staff/surface-config.json`)))!;
  return liveStaff(await config(), async () => (await config()).csrfToken ?? null, caller.fetcher());
};

export async function emptySchool(engine: Engine, portBase: number, database: string, options: { app?: Bundle; setUp?: boolean; env?: Record<string, string> } = {}): Promise<EmptySchool> {
  const server = await boot(engine, portBase, database, options.env);
  try {
    const owner = new Caller(server.base, { origin: server.base });
    await owner.signIn(ADMIN.email, ADMIN.password);
    const connectionId = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
    ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: "EUR" }));
    const upload = async (app: Bundle) => {
      const sent = await owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
      if (![200, 201].includes(sent.status)) throw new Error(`the package was refused: ${JSON.stringify(sent.body).slice(0, 1_500)}`);
    };
    const app = options.app ?? appBundle();
    await upload(app);
    const body = { key: KEY, version: app.version, connectionId };
    const { plan } = ok(await owner.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body));
    ok(await owner.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, modules: { academy: true, school: true } }));
    const signedIn = async () => {
      const caller = new Caller(server.base, { origin: server.base });
      await caller.signInToScreens(ADMIN.email, ADMIN.password, KEY);
      return caller;
    };
    let screens = await signedIn();
    ok(await owner.put("/api/v1/public-api", { enabled: true }));
    ok(await owner.put("/api/v1/settings/email", { publicOrigin: server.base }));
    if (options.setUp !== false) await stepOf(await portOf(screens), 2);
    const key = ok(await new Caller(server.base).get<{ publishableKey: string }>(`/apps/${KEY}/customer/surface-config.json`)).publishableKey;
    return {
      server,
      owner,
      connectionId,
      key,
      port: () => portOf(screens),
      staff: async (role) => {
        const roles = ok(await owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const email = `${role}.${randomBytes(3).toString("hex")}@tessera-staff.dev`;
        const invited = ok(await owner.post<{ invite: { token: string } }>("/api/v1/users", { email, name: STAFF_ROLE_NAMES[role], roleIds: [roles.find((r) => r.name === STAFF_ROLE_NAMES[role])!.id] }), 201);
        const password = `${randomBytes(18).toString("base64url")}Aa1!`;
        ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
        const caller = new Caller(server.base, { origin: server.base });
        await caller.signInToScreens(email, password, KEY);
        await caller.setUpSecondFactor(password);
        return { email, caller, port: () => portOf(caller) };
      },
      signIn: async () => {
        await owner.signIn(ADMIN.email, ADMIN.password);
        screens = await signedIn();
      },
      update: async () => {
        await upload(appBundle());
        const updated = await owner.post(`/api/v1/apps/${KEY}/update`, { publicWider: true, publicAccess: true });
        if (updated.status !== 200) throw new Error(`the update was refused: ${JSON.stringify(updated.body).slice(0, 3_000)}`);
        screens = await signedIn();
      },
    };
  } catch (error) {
    await server.stop();
    throw error;
  }
}

/** What one tab keeps: give the same one again and the page was reloaded, or is back from the payment page. */
export type Tab = Parameters<typeof keptSession>[1];
export function newTab(): NonNullable<Tab> {
  const kept = new Map<string, string>();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) };
}

/** When the first account nobody opened goes; null where none waits. */
export async function firstUnopenedGoes(owner: Caller): Promise<string | null> {
  const { data } = ok(await owner.get<{ data: { apps: { classes: { key: string; firstDue: string | null }[] }[] } }>("/api/v1/privacy/records/classes"));
  const found = data.apps.flatMap((a) => a.classes).find((c) => c.key === "never-opened");
  if (found === undefined) throw new Error("no such record class: never-opened");
  return found.firstDue;
}

/** A stranger's browser on the school's pages. */
export interface Visitor {
  client: PublicClient;
  raw: RawDoors;
  port: LearnerPort;
  /** Every request the page made, by method and path. */
  sent: string[];
}

/** A request from another address of this machine (`127.0.0.2`), as another visitor's comes: Linux has all of 127/8. */
const fetchFrom = (from: string, url: string, init: { method?: string; headers: Headers; body?: unknown }) =>
  new Promise<Response>((answered, failed) => {
    const sent = request(url, { method: init.method ?? "GET", headers: Object.fromEntries(init.headers), localAddress: from }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (part: Buffer) => parts.push(part));
      res.on("end", () => answered(new Response(parts.length === 0 ? null : Buffer.concat(parts), { status: res.statusCode ?? 500, headers: Object.entries(res.headers).map(([k, v]) => [k, String(v)] as [string, string]) })));
    });
    sent.on("error", failed);
    sent.end(typeof init.body === "string" ? init.body : undefined);
  });

export function visitor(at: Pick<EmptySchool, "server" | "key">, staff?: Caller, tab?: Tab, from?: string): Visitor {
  const sent: string[] = [];
  const page = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("origin", at.server.base);
    // Somebody of the school trying the checkout in test mode: their own session goes along, as a browser sends it.
    if (staff !== undefined) for (const [k, v] of Object.entries(staff.sessionHeaders(init.method ?? "GET"))) headers.set(k, v);
    sent.push(`${init.method ?? "GET"} ${new URL(String(input)).pathname}`);
    return from === undefined ? fetch(input, { ...init, headers }) : fetchFrom(from, String(input), { ...init, headers });
  }) as typeof fetch;
  let device: string | null = null;
  const client = createPublicClient({ baseUrl: at.server.base, publishableKey: at.key, fetch: keepingFirstVisit(page), humanCheck: { claim: true }, ...(tab === undefined ? {} : keptSession(at.key, tab)), deviceStore: { get: () => device, set: (next) => void (device = next) } });
  if (client === null) throw new Error("no public client");
  const raw = rawDoors({ baseUrl: at.server.base, publishableKey: at.key, client, fetch: page });
  return { client: named(client), raw, port: publicSource(client, raw), sent };
}

/** A course made and published on the staff's own screens: its lessons in one module, each a text unless `of` says more. */
export async function publishedCourse(port: StaffPort, title: string, lessons: string[], of: { course?: Row; price?: string } = {}): Promise<{ course: Row; lessons: Row[] }> {
  const course = await newCourse(port, title, "recorded");
  const module = await addModule(port, await loadOutline(port, course["id"]), "Part one");
  const made: Row[] = [];
  for (const name of lessons) made.push(await addLesson(port, await loadOutline(port, course["id"]), module["id"], name));
  if (of.course !== undefined) await port.update("courses", course["id"], of.course);
  if (of.price !== undefined) {
    const d = await loadCourses(port);
    await saveWays(port, d, d.courses.find((c) => c["id"] === course["id"])!, { ...waysFormOf(course, offerOf(d.offers!, course), []), price: of.price }, t);
  }
  const [row] = (await port.rows("courses")).filter((c) => c["id"] === course["id"]) as [Row];
  await moveCourse(port, row, "published", waitingOffer(await port.rows("offers"), row));
  return { course: (await port.rows("courses")).find((c) => c["id"] === course["id"])!, lessons: made };
}

export interface Mail {
  to: string[];
  subject: string;
  text: string;
}
export const mails = async (server: Server): Promise<Mail[]> => (await (await fetch(`${server.sink}/messages`)).json()) as Mail[];

/** The code mailed to an address, after the first `after` messages. */
export async function codeFor(server: Server, email: string, after = 0): Promise<string> {
  const mail = await until(async () => (await mails(server)).slice(after).find((m) => m.to.some((to) => to.includes(email)) && m.text.includes("/c#") && /\b\d{6}\b/.test(m.text)), `the code for ${email}`);
  return /\b(\d{6})\b/.exec(mail.text)![1]!;
}

/** Asks for an account, opens it with the mailed code, and says how old they are: a stranger's first minute. */
export async function joins(at: Pick<EmptySchool, "server" | "key">, who: { name: string; email: string; seat?: string }, age: "adult" | "minor" | null = "adult", staff?: Caller, tab?: Tab): Promise<Visitor> {
  const page = visitor(at, staff, tab);
  const after = (await mails(at.server)).length;
  await page.port.makeAccount({ ...who, language: "en-US" });
  // One machine plays everybody here, and one visitor is sent only so many codes a minute: asked again once it is over.
  const deadline = Date.now() + 130_000;
  for (;;) {
    const refused = await page.port.requestLink(who.email, "en-US").then(() => null, (e: unknown) => e);
    if (refused === null) break;
    if ((refused as Error).message !== "locked" || Date.now() > deadline) throw refused;
    await new Promise((r) => setTimeout(r, 10_000));
  }
  const result = await page.port.verifyCode(who.email, await codeFor(at.server, who.email, after));
  if (!result.ok) throw new Error(`the code for ${who.email} was refused`);
  if (age !== null) await page.port.confirmAge(age);
  return page;
}
