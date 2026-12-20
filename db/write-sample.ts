/**
 * `npm run sample` — write everything generated from the manifest and the sample builder:
 *
 *   seeds/learning-platform.sample.json   the bundle an operator adds from Adminium
 *   db/schema.sql                          the stand-alone stack's tables (from manifest.json)
 *   db/seed.sql                            the stand-alone stack's rows (the bundle, resolved)
 *
 * src/data/sample-drift.test.ts fails when any of them is out of date, so run this after changing sample.ts,
 * school-data.js or the manifest (after `npm run manifest`, which it reads).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildEarningsSample, buildFormsSample, buildQuizKeys, buildSample, EARNINGS_SAMPLE_FILE, FORMS_SAMPLE_FILE, QUIZ_KEYS_FILE, SAMPLE_FILE } from "../src/data/sample.ts";
import { schemaSql, seedSql, type ManifestTables } from "../src/data/sample-sql.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")) as ManifestTables;
const bundle = buildSample();

mkdirSync(join(root, "seeds"), { recursive: true });
writeFileSync(join(root, SAMPLE_FILE), `${JSON.stringify(bundle, null, 2)}\n`);
writeFileSync(join(root, EARNINGS_SAMPLE_FILE), `${JSON.stringify(buildEarningsSample(), null, 2)}\n`);
writeFileSync(join(root, FORMS_SAMPLE_FILE), `${JSON.stringify(buildFormsSample(), null, 2)}\n`);
writeFileSync(join(root, QUIZ_KEYS_FILE), `${JSON.stringify(buildQuizKeys(), null, 2)}\n`);
writeFileSync(join(root, "db", "schema.sql"), schemaSql(manifest));
writeFileSync(join(root, "db", "seed.sql"), seedSql(bundle, manifest));

const rows = bundle.tables.reduce((sum, table) => sum + table.rows.length, 0);
console.info(`wrote ${SAMPLE_FILE} (${String(bundle.tables.length)} tables, ${String(rows)} rows), db/schema.sql and db/seed.sql`);
