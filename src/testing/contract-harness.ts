/**
 * The contract's Adminium: the BUILT server of an Adminium checkout (`ADMINIUM_REPO`), booted by its own e2e script
 * on one engine, and this repo's `manifest.json` and sample packed as an operator uploads them. Everything is spoken
 * over HTTP, as the dashboard and the school's screens speak it: nothing reaches into the server's modules.
 *
 * Clinic Desk's harness, cut to what this app needs before it has add-ons of its own to pack or a release to update
 * from. Tests only; nothing that ships imports it.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { bundle, fetchablePorts, type Bundle as Packed, type ContractEngine } from "@adminiumjs/app-kit/testing";

export { until } from "@adminiumjs/app-kit/testing";
export type Engine = ContractEngine;

const REPO = fileURLToPath(new URL("../..", import.meta.url));

export const ADMINIUM_REPO = process.env["ADMINIUM_REPO"] ?? "";
const E2E_SERVER = join(ADMINIUM_REPO, "apps", "e2e", "scripts", "e2e-server.mjs");

/** Why the contract cannot run here, or null when it can. */
export function missing(): string | null {
  if (ADMINIUM_REPO === "") return "ADMINIUM_REPO is not set";
  if (!existsSync(join(ADMINIUM_REPO, "apps", "server", "dist", "app.js"))) return `no built server in ${ADMINIUM_REPO} (pnpm turbo run build --filter=@adminium/e2e...)`;
  if (!existsSync(join(ADMINIUM_REPO, "apps", "dashboard", "dist", "index.html"))) return `no built dashboard in ${ADMINIUM_REPO}`;
  if (!existsSync(E2E_SERVER)) return `no e2e server script in ${ADMINIUM_REPO}`;
  return null;
}

/** The engines this run can reach: SQLite always, the others with their URLs. */
export const ENGINES: [Engine, boolean][] = [
  ["sqlite", true],
  ["postgres", (process.env["TEST_POSTGRES_URL"] ?? "") !== ""],
  ["mysql", (process.env["TEST_MYSQL_URL"] ?? "") !== ""],
];

/** The Adminium release of the checkout the contract boots. */
export function serverVersion(): string {
  return (JSON.parse(readFileSync(join(ADMINIUM_REPO, "apps", "server", "package.json"), "utf8")) as { version: string }).version;
}

export type Bundle = Packed & { key: string; version: string };

/**
 * This repo's app: its manifest, its sample and a stand-in page for each side; `version` packs it as a later one, and
 * `edit` changes the manifest first (a forged entry the install must refuse). `manifest` packs a released version's
 * manifest instead of this repo's (`released.ts`), with the sample cut to the tables and columns it has.
 */
export function appBundle(options: { version?: string; edit?: (manifest: Record<string, unknown>) => void; manifest?: Record<string, unknown> } = {}): Bundle {
  const manifest = (options.manifest ?? JSON.parse(readFileSync(join(REPO, "manifest.json"), "utf8"))) as { key: string; version: string; sampleData?: { file: string; addOns?: Record<string, { file: string; quizKeys?: string }> } };
  options.edit?.(manifest as unknown as Record<string, unknown>);
  const version = options.version ?? manifest.version;
  const files: Record<string, Buffer> = {
    "package.json": Buffer.from(JSON.stringify({ name: `@adminiumjs/app-${manifest.key}`, version })),
    "manifest.json": Buffer.from(`${JSON.stringify({ ...manifest, version }, null, 2)}\n`),
    "staff/index.html": Buffer.from('<!doctype html><html><body data-app="learning-staff"></body></html>'),
    "customer/index.html": Buffer.from('<!doctype html><html><body data-app="learning-customer"></body></html>'),
  };
  if (manifest.sampleData !== undefined) {
    const sample = readFileSync(join(REPO, manifest.sampleData.file));
    files[manifest.sampleData.file] = options.manifest === undefined ? sample : cutTo(options.manifest, sample);
  }
  // The sample's rows for an add-on (Earnings', LA58) ship beside it.
  for (const section of Object.values(manifest.sampleData?.addOns ?? {})) {
    files[section.file] = readFileSync(join(REPO, section.file));
    // A section's quiz keys (Forms) come in a file of their own.
    if (section.quizKeys !== undefined) files[section.quizKeys] = readFileSync(join(REPO, section.quizKeys));
  }
  // The words ride beside the manifest, as `publish-app.mjs` packs them: the points to check name them, and Adminium
  // refuses a point that names a word the package lacks. A released version's manifest comes without its words.
  if (options.manifest === undefined)
    for (const path of readdirSync(join(REPO, "translations"), { recursive: true, encoding: "utf8" }))
      if (path.endsWith(".json") && !path.startsWith("status")) files[`translations/${path}`] = readFileSync(join(REPO, "translations", path));
  return { ...bundle(files), key: manifest.key, version };
}

/** The sample with only the tables and columns a manifest declares (a row's `@` directives stay). */
function cutTo(manifest: Record<string, unknown>, sample: Buffer): Buffer {
  const declared = new Map((manifest["requiredSchema"] as { tables: { ref: string; columns: { ref: string }[] }[] }).tables.map((t) => [t.ref, new Set(t.columns.map((c) => c.ref))]));
  const read = JSON.parse(sample.toString("utf8")) as { tables: { ref: string; rows: Record<string, unknown>[] }[] };
  const tables = read.tables.flatMap((t) => {
    const columns = declared.get(t.ref);
    return columns === undefined ? [] : [{ ...t, rows: t.rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k.startsWith("@") || columns.has(k)))) }];
  });
  return Buffer.from(JSON.stringify({ ...read, tables }));
}

export interface Server {
  base: string;
  /** The e2e server's mail sink: `GET ${sink}/messages` lists what Adminium sent. */
  sink: string;
  log(): string;
  stop(): Promise<void>;
}

/** Boot the built Adminium on one engine; resolves once it serves. It takes four ports from `port`. */
export async function boot(engine: Engine, port: number, database: string, extraEnv: Record<string, string> = {}): Promise<Server> {
  fetchablePorts(port, 4, `the ${engine} server`);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...extraEnv,
    NODE_ENV: process.env.NODE_ENV ?? "test",
    E2E_ENGINE: engine,
    E2E_PORT: String(port),
    E2E_SMTP_PORT: String(port + 1),
    E2E_SINK_PORT: String(port + 2),
    E2E_FAKE_LLM_PORT: String(port + 3),
    E2E_DATABASE: database,
  };
  const child: ChildProcess = spawn(process.execPath, [E2E_SERVER], { cwd: join(ADMINIUM_REPO, "apps", "e2e"), env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout?.on("data", (chunk: Buffer) => (log += chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => (log += chunk.toString()));
  const base = `http://127.0.0.1:${String(port)}`;
  const deadline = Date.now() + 180_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`the ${engine} server exited:\n${log.slice(-4000)}`);
    try {
      if ((await fetch(`${base}/api/v1/healthz`)).ok) break;
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline) {
      child.kill("SIGKILL");
      throw new Error(`the ${engine} server never answered:\n${log.slice(-4000)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return {
    base,
    sink: `http://127.0.0.1:${String(port + 2)}`,
    log: () => log,
    stop: () =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once("exit", () => resolve());
        child.kill("SIGTERM");
        setTimeout(() => child.kill("SIGKILL"), 5_000);
      }),
  };
}

export interface Reply<T = unknown> {
  status: number;
  body: T;
  code: string | undefined;
  details: Record<string, unknown>;
}

/** A caller: the operator (a session cookie) or a stranger's browser. */
export class Caller {
  private cookie = "";
  private csrf = "";
  readonly base: string;
  private readonly headers: Record<string, string>;
  constructor(base: string, headers: Record<string, string> = {}) {
    this.base = base;
    this.headers = headers;
  }

  async send<T = unknown>(method: string, path: string, body?: unknown): Promise<Reply<T>> {
    for (let attempt = 0; ; attempt += 1) {
      const res = await fetch(`${this.base}${path}`, {
        method,
        headers: {
          ...this.headers,
          ...(this.cookie === "" ? {} : { cookie: this.cookie }),
          ...(this.csrf === "" || method === "GET" ? {} : { "x-adminium-csrf": this.csrf }),
          ...(body === undefined ? {} : Buffer.isBuffer(body) ? { "content-type": "application/octet-stream" } : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body) }),
      });
      const set = res.headers.getSetCookie?.() ?? [];
      if (set.length > 0) this.cookie = set.map((c) => c.split(";")[0]).join("; ");
      if (res.status === 429 && attempt < 6) {
        const said = /in (\d+) seconds?/.exec(await res.clone().text())?.[1];
        await new Promise((resolve) => setTimeout(resolve, said === undefined ? 5_000 : (Number(said) + 1) * 1_000));
        continue;
      }
      const text = await res.text();
      let parsed: unknown = text;
      try {
        parsed = text === "" ? null : JSON.parse(text);
      } catch {
        // not JSON
      }
      const error = (parsed as { error?: { code?: string; details?: Record<string, unknown> } } | null)?.error;
      return { status: res.status, body: parsed as T, code: error?.code, details: error?.details ?? {} };
    }
  }

  async signIn(email: string, password: string): Promise<void> {
    ok(await this.post("/api/v1/auth/login", { email, password }));
    this.csrf = ok(await this.get<{ data: { csrfToken: string } }>("/api/v1/bootstrap")).data.csrfToken;
  }

  /** Sign in as a member of staff whose roles open only the app's own screens: their CSRF token comes with the staff surface's config, not the dashboard's bootstrap. */
  async signInToScreens(email: string, password: string, app = "learning-platform"): Promise<void> {
    ok(await this.post("/api/v1/auth/login", { email, password }));
    this.csrf = ok(await this.get<{ csrfToken: string }>(`/apps/${app}/staff/surface-config.json`)).csrfToken;
  }

  /**
   * Set up a second factor for this caller's person (LA23: a role that needs one grants nothing but the app's screens
   * until it is set up), as the staff shell sends them to: enrol, then activate with a code from the secret.
   */
  /** Set up a second factor: Adminium asks the password again first (T19a F12, rc.19). */
  async setUpSecondFactor(password: string): Promise<string> {
    const { secret } = ok(await this.post<{ data: { secret: string } }>("/api/v1/auth/2fa/enroll", { password })).data;
    ok(await this.post("/api/v1/auth/2fa/activate", { code: totp(secret) }));
    return secret;
  }

  /** What a browser signed in as this caller sends with a request: its session cookie, and its CSRF token on a write. */
  sessionHeaders(method = "GET"): Record<string, string> {
    return { ...(this.cookie === "" ? {} : { cookie: this.cookie }), ...(this.csrf === "" || method.toUpperCase() === "GET" ? {} : { "x-adminium-csrf": this.csrf }) };
  }

  /** A `fetch` that goes to this server as this caller, for a same-origin client (the staff port's session transport). */
  fetcher(): typeof fetch {
    return (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const headers = new Headers(init.headers);
      for (const [k, v] of Object.entries(this.headers)) headers.set(k, v);
      // As a browser: a request that leaves the session out carries no cookie, and an answer to it sets none.
      const session = init.credentials !== "omit";
      if (session && this.cookie !== "") headers.set("cookie", this.cookie);
      const res = await fetch(url.startsWith("/") ? `${this.base}${url}` : url, { ...init, headers });
      const set = session ? (res.headers.getSetCookie?.() ?? []) : [];
      if (set.length > 0) this.cookie = set.map((c) => c.split(";")[0]).join("; ");
      return res;
    }) as typeof fetch;
  }

  get = <T = unknown>(path: string) => this.send<T>("GET", path);
  post = <T = unknown>(path: string, body?: unknown) => this.send<T>("POST", path, body ?? {});
  patch = <T = unknown>(path: string, body: unknown) => this.send<T>("PATCH", path, body);
  put = <T = unknown>(path: string, body: unknown) => this.send<T>("PUT", path, body);
}

/** Expect a status, and hand back the body. */
export function ok<T>(reply: Reply<T>, status = 200): T {
  if (reply.status !== status) throw new Error(`expected ${String(status)}, got ${String(reply.status)}: ${JSON.stringify(reply.body).slice(0, 1500)}`);
  return reply.body;
}

/** RFC 4648 base32, as an authenticator app reads a secret. */
function base32(text: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of text.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** The six-digit code an authenticator shows now (RFC 6238: SHA-1, 30 seconds), as Adminium checks it. */
export function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac("sha1", base32(secret)).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const n = (mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, "0");
}
