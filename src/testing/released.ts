/**
 * A released version of this app, for the tests that update from it: its manifest, taken from the package an install
 * downloads (or the file named in `RELEASED_APP`), only when the package's hash is the one `RELEASES.json` lists. The
 * sample is this repo's, cut to the tables and columns that version has: no release up to 0.2.2 carries one.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { appBundle, type Bundle } from "./contract-harness.ts";

const KEY = "learning-platform";
const RELEASES = fileURLToPath(new URL("../../RELEASES.json", import.meta.url));

export async function releasedApp(version: string): Promise<Bundle> {
  const { releases } = JSON.parse(readFileSync(RELEASES, "utf8")) as { releases: { version: string; integrity: string }[] };
  const listed = releases.find((r) => r.version === version);
  if (listed === undefined) throw new Error(`RELEASES.json lists no ${version}`);
  const file = process.env["RELEASED_APP"] ?? "";
  const buffer = existsSync(file) ? readFileSync(file) : await download(`https://downloads.adminium.dev/apps/${KEY}/${KEY}-${version}.tgz`);
  if (`sha512-${createHash("sha512").update(buffer).digest("base64")}` !== listed.integrity) throw new Error(`the ${version} package is not the one RELEASES.json lists`);
  const manifest = JSON.parse(execFileSync("tar", ["-xzOf", "-", "package/manifest.json"], { input: buffer, maxBuffer: 64 * 1024 * 1024 }).toString("utf8")) as Record<string, unknown>;
  return appBundle({ manifest });
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${String(res.status)}`);
  return Buffer.from(await res.arrayBuffer());
}
