/**
 * THE SAMPLE, THE STAND-ALONE SQL AND THE MANIFEST AGREE — AND THE SAMPLE IS A SCHOOL THAT COULD EXIST.
 *
 * `seeds/learning-platform.sample.json`, `db/schema.sql` and `db/seed.sql` are written by `npm run sample`. This holds
 * the committed files to a fresh build, puts the bundle through the checks Adminium runs when an operator adds it,
 * and — because Adminium writes sample rows as history, with no rule run and no stamp — checks here what a person's
 * write would have had to meet: every required column said, every value one its column takes, and the school's own
 * rules on the rows (D39, D43, D45, D55).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseManifest, sampleBundleIssues, sampleBundleSchema } from "@adminiumjs/manifest";
import { describe, expect, it } from "vitest";

import { buildSample, samplePeople, SAMPLE_FILE, type SampleRow } from "./sample.ts";
import { resolveSample, schemaSql, seedSql, type ManifestTables } from "./sample-sql.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = (path: string) => readFileSync(join(root, path), "utf8");
const raw = JSON.parse(read("manifest.json")) as ManifestTables & { requiredSchema: { tables: { ref: string; columns: Col[] }[] } };
interface Col { ref: string; type: string; role?: string; nullable?: boolean; default?: unknown; enum?: string[]; maxLength?: number; rules?: Record<string, unknown> }
const bundle = buildSample();
const table = (ref: string) => bundle.tables.find((t) => t.ref === ref)?.rows ?? [];
const resolved = resolveSample(bundle, raw);

describe("the files are fresh", () => {
  it("the committed bundle, schema.sql and seed.sql are what `npm run sample` writes", () => {
    expect(read(SAMPLE_FILE)).toBe(`${JSON.stringify(bundle, null, 2)}\n`);
    expect(read("db/schema.sql")).toBe(schemaSql(raw));
    expect(read("db/seed.sql")).toBe(seedSql(bundle, raw));
  });
});

describe("Adminium would add it", () => {
  it("passes the bundle checks Adminium runs on an add", () => {
    const manifest = parseManifest(raw);
    expect(sampleBundleIssues(sampleBundleSchema.parse(bundle), manifest)).toEqual([]);
  });

  it("says every column a person's write must say, and only values its column takes", () => {
    const problems: string[] = [];
    for (const { ref, rows } of bundle.tables) {
      const columns = raw.requiredSchema.tables.find((t) => t.ref === ref)!.columns;
      rows.forEach((row, i) => {
        for (const c of columns) {
          const worked = ["formula", "copy", "rollup", "code", "sequence", "stamp"].some((k) => c.rules?.[k] !== undefined);
          if (c.role === undefined && c.nullable !== true && c.default === undefined && !worked && (row[c.ref] === undefined || row[c.ref] === null)) problems.push(`${ref}[${String(i)}].${c.ref} is required`);
          const v = row[c.ref];
          if (c.type === "enum" && typeof v === "string" && !(c.enum ?? []).includes(v)) problems.push(`${ref}[${String(i)}].${c.ref}: "${v}"`);
          if (c.type === "text" && typeof v === "string" && c.maxLength !== undefined && v.length > c.maxLength) problems.push(`${ref}[${String(i)}].${c.ref} is too long`);
        }
      });
    }
    expect(problems).toEqual([]);
  });

  it("names only its own sample people, each with a role of the app", () => {
    const roles = new Set((JSON.parse(read("manifest.json")) as { roles: { key: string }[] }).roles.map((r) => r.key));
    for (const p of samplePeople()) expect(roles.has(p.role), p.key).toBe(true);
    const keys = new Set(samplePeople().map((p) => p.key));
    const people = JSON.stringify(bundle).match(/"@person":"[^"]+"/g) ?? JSON.stringify(bundle).match(/"@person": "[^"]+"/g) ?? [];
    for (const one of people) expect(keys.has(one.split('"')[3]!), one).toBe(true);
  });

  it("writes nothing Adminium sends: no queued e-mail", () => {
    expect(table("outbox")).toEqual([]);
    expect(read(SAMPLE_FILE)).not.toMatch(/@(?!example\.com)[a-z0-9.-]+\.[a-z]{2,}"/);
  });
});

describe("the members (LA28: recorded as Adminium's own test memberships)", () => {
  it("has the comps' five members, each with a period per month paid and nothing still due", () => {
    expect(table("memberships").map((m) => m["status"])).toEqual(["active", "active", "lapsed", "active", "active"]);
    expect(table("membership_periods").length).toBe(10);
    for (const p of table("membership_periods")) expect([p["state"], p["due"]]).toEqual(["paid", 0]);
  });
  it("spends Aylin's credit on Business English and recalls Tom's with his lapsed membership (D35)", () => {
    const unlocks = table("course_unlocks");
    expect(unlocks.map((u) => [u["membership_id"], u["recalled_at"] === null])).toEqual([
      [{ "@ref": "member:aylin" }, true],
      [{ "@ref": "member:tom" }, false],
    ]);
  });
});

describe("the rows keep the school's rules", () => {
  const people = new Map(resolved["people"]!.map((p) => [p["id"], p]));

  it("every gate source row is written by Adminium, a payment, a membership or staff (D43)", () => {
    for (const e of resolved["enrolments"]!) expect(["engine", "payments", "membership", "staff"]).toContain(e["written_by"]);
  });

  it("no minor bought anything, and Leo's course waits for his guardian (D39)", () => {
    for (const p of resolved["purchases"]!) expect(people.get(p["buyer_id"])?.["minor"], String(p["buyer_id"])).toBe(false);
    const leo = resolved["people"]!.find((p) => p["name"] === "Leo Santos")!;
    expect(resolved["approvals"]!.filter((a) => a["student_id"] === leo["id"]).map((a) => a["state"])).toEqual(["waiting"]);
  });

  it("an active guardian link has both proofs; an invited one has no confirmation (D45)", () => {
    for (const l of resolved["guardian_links"]!) {
      if (l["state"] === "active") expect(l["guardian_proved_at"] !== null && (l["office_confirmed_at"] !== null || l["student_accepted_at"] !== null)).toBe(true);
      if (l["state"] === "invited") expect([l["office_confirmed_at"], l["student_accepted_at"]]).toEqual([null, null]);
    }
  });

  it("a sale is net plus VAT, and a withdrawal keeps and refunds its price within 14 days (D55)", () => {
    const cents = (v: unknown) => Math.round(Number(v) * 100);
    for (const p of resolved["purchases"]!) expect(cents(p["net"]) + cents(p["vat"]), String(p["ref"])).toBe(cents(p["price"]));
    for (const w of resolved["withdrawals"]!) {
      const purchase = resolved["purchases"]!.find((p) => p["id"] === w["purchase_id"])!;
      expect(cents(w["kept"]) + cents(w["refund"])).toBe(cents(purchase["price"]));
      // 14 days on the school's calendar (a day across the clocks going back is 25 hours).
      const lisbon = (at: unknown) => new Date(String(at)).toLocaleString("sv-SE", { timeZone: "Europe/Lisbon" });
      const [day, time] = lisbon(w["received_at"]).split(" ");
      expect(lisbon(w["refund_by"])).toBe(`${new Date(Date.parse(`${day!}T00:00:00Z`) + 14 * 86_400_000).toISOString().slice(0, 10)} ${time!}`);
      expect(Date.parse(String(w["refunded_at"]))).toBeLessThanOrEqual(Date.parse(String(w["refund_by"])));
    }
  });

  it("the clock is Tuesday 13 October 2026 in Lisbon: today's B1 Evenings session is tonight at 19:00, and planned", () => {
    const tonight = resolved["sessions"]!.find((s) => s["course_id"] === 7 && s["n"] === 9)!;
    expect(tonight["starts_at"]).toBe("2026-10-13T18:00:00.000Z");
    expect(tonight["state"]).toBe("planned");
    const rows = table("sessions") as SampleRow[];
    expect(rows.every((s) => (s["starts_at"] as { "@week"?: boolean })["@week"] === true)).toBe(true);
  });
});
