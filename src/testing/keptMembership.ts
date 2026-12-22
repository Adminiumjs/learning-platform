/**
 * Writes the state only a live payment service brings about into Adminium's
 * own store, where the contract has no such service: a kept membership becomes
 * a real one, cancelled for a later day, or a sign-up left open. Tests only.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ADMINIUM_REPO } from "./contract-harness.ts";

export function keepAs(port: number, id: string, values: Record<string, string | number | null>): void {
  const load = createRequire(join(ADMINIUM_REPO, "apps", "e2e", "package.json"));
  const Database = load("better-sqlite3") as new (file: string) => { prepare(sql: string): { run(...values: unknown[]): { changes: number } }; close(): void };
  const dir = readFileSync(join(tmpdir(), `adminium-e2e-datadir-${String(port)}.txt`), "utf8").trim();
  const file = readdirSync(dir).filter((name) => name.endsWith(".db")).map((name) => join(dir, name))[0]!;
  const db = new Database(file);
  try {
    const names = Object.keys(values);
    const done = db.prepare(`UPDATE adminium_memberships SET ${names.map((name) => `${name} = ?`).join(", ")} WHERE id = ?`).run(...Object.values(values), id);
    if (done.changes !== 1) throw new Error("no such membership in Adminium's store");
  } finally {
    db.close();
  }
}
