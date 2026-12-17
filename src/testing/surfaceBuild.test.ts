/**
 * THE BUILD-TIME SPLIT IS REAL (the Clinic Desk gate, for this app).
 *
 * The customer bundle is served to anyone: it must carry no staff screen and
 * not the sample school; the staff bundle no customer page; the sample build
 * both the customer side and the sample. Only the built bytes can say so, so
 * this builds all three and reads them. It never skips: a marker that can't be
 * found is a finding.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REPO = resolve(import.meta.dirname, "../..");
const CUSTOMER = 'data-side":"customer"';
const STAFF = 'data-side":"staff"';
// A string only the sample school has: its code for signing in on the sample, and its own name.
const SAMPLE_MARKS = ["482917", "Rua das Flores 41"];

function bundleOf(outDir: string): string {
  const assets = join(outDir, "assets");
  const js = readdirSync(assets).filter((f) => f.endsWith(".js"));
  if (js.length === 0) throw new Error(`no .js in ${assets}`);
  return js.map((f) => readFileSync(join(assets, f), "utf8")).join("\n");
}

function build(outDir: string, env: Record<string, string>): string {
  execFileSync("npx", ["vite", "build", "--outDir", outDir, "--emptyOutDir", "--logLevel", "error"], {
    cwd: REPO,
    env: { ...process.env, NODE_ENV: "production", VITE_ADMINIUM_SURFACE_SIDE: "", VITE_ADMINIUM_API_BASE_URL: "", VITE_ADMINIUM_PUBLISHABLE_KEY: "", ...env },
    stdio: "pipe",
  });
  return bundleOf(outDir);
}

const dirs: string[] = [];
let sample = "";
let staff = "";
let customer = "";

beforeAll(() => {
  for (let i = 0; i < 3; i++) dirs.push(mkdtempSync(join(tmpdir(), "lp-surface-")));
  sample = build(dirs[0]!, {});
  staff = build(dirs[1]!, { VITE_ADMINIUM_SURFACE_SIDE: "staff" });
  customer = build(dirs[2]!, { VITE_ADMINIUM_SURFACE_SIDE: "customer" });
}, 240_000);

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

describe("the three builds", () => {
  it("the sample build carries the customer side and the sample school", () => {
    expect(sample.replace(/\s/g, "")).toContain(CUSTOMER);
    for (const mark of SAMPLE_MARKS) expect(sample).toContain(mark);
  });
  it("the customer build carries no staff screen and no sample school", () => {
    expect(customer.replace(/\s/g, "")).toContain(CUSTOMER);
    expect(customer.replace(/\s/g, "")).not.toContain(STAFF);
    for (const mark of SAMPLE_MARKS) expect(customer).not.toContain(mark);
  });
  it("the staff build carries no customer page and no sample school", () => {
    expect(staff.replace(/\s/g, "")).toContain(STAFF);
    expect(staff.replace(/\s/g, "")).not.toContain(CUSTOMER);
    for (const mark of SAMPLE_MARKS) expect(staff).not.toContain(mark);
  });
  it("only the staff build carries the staff frame (T16)", () => {
    expect(staff).toContain("s-aside");
    expect(customer).not.toContain("s-aside");
    expect(sample).not.toContain("s-aside");
  });
});
