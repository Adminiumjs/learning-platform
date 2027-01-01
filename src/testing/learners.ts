/**
 * The school's own pages, as a learner, a guardian or a buyer uses them on a built Adminium (plan 92 app-engine): the
 * public API switched on, the customer key from the surface's config, and a person signed in by the link Adminium
 * e-mails them, read from the e2e server's mail sink. Each person gets the learner's port the pages use
 * (`publicSource`), over the real public client. Tests only.
 */
import { createPublicClient, PublicApiError, type PublicClient } from "@adminiumjs/public-client";

import { named, rawDoors, type RawDoors } from "../data/doors.ts";
import type { LearnerPort } from "../data/port.ts";
import { publicSource } from "../data/publicSource.ts";
import { Caller, ok, until, type Server } from "./contract-harness.ts";
import type { Tessera } from "./staffInstall.ts";

type Row = Record<string, unknown>;

export interface School {
  key: string;
  /** A fetch that sends what a browser on the school's page sends: its origin. */
  fetch: typeof fetch;
}

export interface Learner {
  email: string;
  client: PublicClient;
  raw: RawDoors;
  port: LearnerPort;
}

/** Switch the public side on, as Studio does, and read the customer key the school's pages are served with. */
export async function openSchool(at: Tessera): Promise<School> {
  ok(await at.owner.put("/api/v1/public-api", { enabled: true }));
  ok(await at.owner.put("/api/v1/settings/email", { publicOrigin: at.server.base }));
  const config = ok(await new Caller(at.server.base).get<{ publishableKey: string }>("/apps/learning-platform/customer/surface-config.json"));
  const origin = at.server.base;
  const fetchAsPage = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("origin", origin);
    return fetch(input, { ...init, headers });
  }) as typeof fetch;
  return { key: config.publishableKey, fetch: fetchAsPage };
}

/**
 * The active guardian links each new address was moved off (LA46: a new address drops the proofs made from the old
 * one), by address: proved again once its person signs in from it (`signIn`).
 */
const moved = new Map<string, string[]>();

/** Give a sample person an address Adminium sends to (the sample's are on example.com, which it never sends to). */
export async function reachable(at: Tessera, name: string): Promise<string> {
  const owner = await at.port("owner");
  const person = (await owner.rows("people")).find((p) => p["name"] === name);
  if (person === undefined) throw new Error(`no sample person "${name}"`);
  const email = `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@tessera-learners.dev`;
  if (person["email"] === email) return email;
  const mine = (l: Row) => l["state"] === "active" && (String(l["guardian_id"]) === String(person["id"]) || String(l["student_id"]) === String(person["id"]));
  moved.set(email, [...(moved.get(email) ?? []), ...(await owner.rows("guardian_links")).filter(mine).map((l) => String(l["id"]))]);
  await owner.update("people", person["id"], { email });
  return email;
}

/**
 * The links a new address took the proofs of, proved again as the school's pages do it: the person, just signed in from
 * the new mailbox, proves it (a guardian) or accepts again (an adult student); the office checks a minor's link again.
 */
async function proveAgain(at: Tessera, learner: Learner): Promise<void> {
  const ids = moved.get(learner.email) ?? [];
  moved.delete(learner.email);
  if (ids.length === 0) return;
  const wire = (await learner.raw.send<{ data: { following: { id: string; state: string; guardianProved: boolean }[]; followedBy: { id: string; state: string; studentAccepted: boolean }[] } }>("GET", "/public/guardians")).data;
  for (const l of wire.following) if (ids.includes(String(l.id)) && l.state !== "active" && !l.guardianProved) await learner.raw.send("POST", `/public/guardians/${encodeURIComponent(l.id)}/prove`, {});
  const owner = await at.port("owner");
  for (const l of (await owner.rows("guardian_links")).filter((x) => ids.includes(String(x["id"])) && x["state"] !== "active")) {
    await owner.update("guardian_links", l["id"], { office_confirmed_at: new Date().toISOString(), office_confirmed_by: "contract", office_check: "in person, with ID", state: "active" });
  }
}

/** The mail Adminium sent to an address that carries a sign-in link: its token and its code. */
async function signInMail(server: Server, email: string, after: number): Promise<{ token: string; code: string | null }> {
  const mail = await until(async () => {
    const messages = (await (await fetch(`${server.sink}/messages`)).json()) as { to: string[]; text: string }[];
    return messages.slice(after).find((m) => m.to.some((to) => to.includes(email)) && m.text.includes("/c#"));
  }, `the sign-in mail to ${email}`);
  return { token: /\/c#([A-Za-z0-9_-]{20,})/.exec(mail.text)![1]!, code: /\b(\d{6})\b/.exec(mail.text)?.[1] ?? null };
}

/** One script plays many people from one address: what the page's limits hold back a moment is asked again after it. */
export async function patiently<T>(ask: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await ask();
    } catch (error) {
      if (!(error instanceof PublicApiError) || attempt >= 4 || error.status !== 429) throw error;
      await new Promise((resolve) => setTimeout(resolve, (Math.min(error.retryAfterSeconds ?? 30, 90) + 1) * 1_000));
    }
  }
}

/** A person on the school's page: a client of their own, signed in by the e-mailed link (or its code, kept signed in). */
export async function signIn(at: Tessera, school: School, email: string, options: { remember?: boolean } = {}): Promise<Learner> {
  const client = createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch, humanCheck: { claim: true }, deviceStore: memoryStore() });
  if (client === null) throw new Error("no public client");
  const raw = rawDoors({ baseUrl: at.server.base, publishableKey: school.key, client, fetch: school.fetch });
  const port = publicSource(client, raw);
  const before = ((await (await fetch(`${at.server.sink}/messages`)).json()) as unknown[]).length;
  // Adminium limits how often one address (and one caller) asks for a link: a test that signs many people in waits.
  for (let attempt = 0; ; attempt += 1) {
    try {
      await client.requestLink({ email, lang: "en-US" });
      break;
    } catch (error) {
      if (!(error instanceof PublicApiError) || attempt >= 8 || error.status !== 429) throw error;
      await new Promise((resolve) => setTimeout(resolve, (Math.min(error.retryAfterSeconds ?? 30, 90) + 1) * 1_000));
    }
  }
  const mail = await signInMail(at.server, email, before);
  if (options.remember === true) {
    if (mail.code === null) throw new Error("the sign-in mail has no code");
    await port.keepSignedIn(true);
    const result = await port.verifyCode(email, mail.code);
    if (!result.ok) throw new Error(`the code was refused (${String(result.triesLeft)} tries left)`);
  } else if (!(await port.openLink(mail.token))) {
    throw new Error(`the sign-in link for ${email} did not open`);
  }
  // The client as the port speaks it: the app's table names, mapped to the key's refs.
  const learner = { email, client: named(client), raw, port };
  await proveAgain(at, learner);
  return learner;
}

function memoryStore() {
  let token: string | null = null;
  return { get: () => token, set: (next: string | null) => void (token = next) };
}
