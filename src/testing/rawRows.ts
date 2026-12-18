/**
 * A row put straight into the e2e server's source database (tests only): a row an add-on's own door writes (a Forms
 * answer, a review), placed as that door would leave it, so the app's links to it can be written through Adminium's
 * API by the roles that write them. The drivers are the Adminium checkout's own (`apps/e2e`), as `rawTables` loads them.
 */
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ADMINIUM_REPO, type Engine } from "./contract-harness.ts";

type Value = string | number | boolean | null;

const load = (name: string): unknown => createRequire(join(ADMINIUM_REPO, "apps", "e2e", "package.json"))(name);

/** A moment as each engine's column takes it. */
export function momentFor(engine: Engine, at: Date): string {
  return engine === "mysql" ? at.toISOString().slice(0, 19).replace("T", " ") : at.toISOString();
}

interface SqliteDb {
  prepare(sql: string): { run(...v: Value[]): void };
  close(): void;
}
interface PgClient {
  connect(): Promise<void>;
  query(sql: string, v: Value[]): Promise<unknown>;
  end(): Promise<void>;
}
interface MysqlConn {
  execute(sql: string, v: Value[]): Promise<unknown>;
  end(): Promise<void>;
}

export async function insertRaw(engine: Engine, port: number, database: string, table: string, row: Record<string, Value>): Promise<void> {
  const columns = Object.keys(row);
  const values = columns.map((c) => row[c] ?? null);
  const quoted = (q: string) => columns.map((c) => `${q}${c}${q}`).join(", ");
  if (engine === "sqlite") {
    const Database = load("better-sqlite3") as new (file: string) => SqliteDb;
    const db = new Database(join(tmpdir(), `adminium-e2e-source-sqlite-${String(port)}.db`));
    try {
      db.prepare(`INSERT INTO "${table}" (${quoted('"')}) VALUES (${columns.map(() => "?").join(", ")})`).run(...values.map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : v)));
    } finally {
      db.close();
    }
    return;
  }
  if (engine === "postgres") {
    const url = new URL(process.env["TEST_POSTGRES_URL"] ?? "");
    url.pathname = `/${database}`;
    const { Client } = load("pg") as { Client: new (o: { connectionString: string }) => PgClient };
    const client = new Client({ connectionString: url.toString() });
    await client.connect();
    try {
      await client.query(`INSERT INTO "${table}" (${quoted('"')}) VALUES (${columns.map((_, i) => `$${String(i + 1)}`).join(", ")})`, values);
    } finally {
      await client.end();
    }
    return;
  }
  const url = new URL(process.env["TEST_MYSQL_URL"] ?? "");
  url.pathname = `/${database}`;
  const mysql = load("mysql2/promise") as { createConnection(uri: string): Promise<MysqlConn> };
  const conn = await mysql.createConnection(url.toString());
  try {
    await conn.execute(`INSERT INTO ${"`"}${table}${"`"} (${quoted("`")}) VALUES (${columns.map(() => "?").join(", ")})`, values);
  } finally {
    await conn.end();
  }
}
