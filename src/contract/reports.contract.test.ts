/**
 * O8 REPORTS ON A BUILT ADMINIUM, ON EVERY ENGINE (plan 92 T16 slice 1).
 *
 * The app and its sample installed as `contract.test.ts` installs them; then the report cards' queries
 * (`src/reports/o8.ts`) asked through `POST /api/v1/widget-data/batch` by the owner and by a member of staff in each
 * role that has Reports in its menu (school office, finance, head of school), each signed in to the app's own screens.
 * Every card answers, and folds into the figures `figuresFromRows` works out from the rows the owner reads: so the
 * figures the screen draws are the engine's, the same on SQLite, Postgres and MySQL, for every role that sees them.
 *
 * Runs where `contract.test.ts` runs (`ADMINIUM_REPO`, `TEST_POSTGRES_URL`, `TEST_MYSQL_URL`); four ports from
 * `REPORTS_PORT_BASE` (4981), so it never meets the main contract's.
 */
import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { figuresFromRows, foldAnswers, reportQueries, type ReportScope } from "../reports/o8.ts";
import { appBundle, boot, Caller, ENGINES, missing, ok, serverVersion, until, type Server } from "../testing/contract-harness.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["REPORTS_PORT_BASE"] ?? 4981);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const KEY = "learning-platform";
const PREFIX = "learning_platform_";
const ZONE = "Europe/Lisbon";

type Row = Record<string, unknown>;
type Answer = { ok: true; result: unknown } | { ok: false; error: { code: string; message: string; statusCode: number } };

const dayOf = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(s));
};

describe.skipIf(why !== null)(`O8 reports on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let owner: Caller;
      let connectionId = "";
      let tableIds: Record<string, string> = {};
      const staff: Record<string, Caller> = {};

      const data = (ref: string) => `/api/v1/data/${connectionId}/${encodeURIComponent(tableIds[ref]!)}`;
      const rows = async (ref: string): Promise<Row[]> => {
        const out: Row[] = [];
        for (let offset = 0; ; offset += 200) {
          const page = ok(await owner.get<{ data: Row[] }>(`${data(ref)}?limit=200&offset=${String(offset)}`)).data;
          out.push(...page);
          if (page.length < 200) return out;
        }
      };

      beforeAll(async () => {
        server = await boot(engine, PORT_BASE, `lp_reports_${engine}${SUFFIX}`);
        owner = new Caller(server.base, { origin: server.base });
        await owner.signIn(ADMIN.email, ADMIN.password);
        const connections = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections"));
        connectionId = connections.connections.find((c) => c.name === "northwind")!.id;
        ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: "EUR" }));

        const app = appBundle();
        const uploaded = await owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
        expect([200, 201], JSON.stringify(uploaded.body).slice(0, 800)).toContain(uploaded.status);
        const body = { key: app.key, version: app.version, connectionId };
        const plan = ok(await owner.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body)).plan;
        // Tessera runs all three kinds of school (O11's "All three"): the office's and the head's roles are of the academy and the school.
        ok(await owner.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, modules: { academy: true, school: true } }));
        const schema = ok(await owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        tableIds = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX)).map((t) => [t.name.slice(PREFIX.length), t.id]));
        const { jobId } = ok(await owner.post<{ jobId: string }>(`/api/v1/apps/${KEY}/sample-data`));
        const job = await until(async () => {
          const found = ok(await owner.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`)).data;
          return found.status === "succeeded" || found.status === "failed" ? found : undefined;
        }, "the sample to be added", 300_000, 2_000);
        expect(job.lastError ?? null).toBeNull();

        // A member of staff in each role that has Reports in its menu, signed in to the app's own screens.
        const roles = ok(await owner.get<{ roles: { id: string; name: string; key?: string }[] }>("/api/v1/roles")).roles;
        for (const [key, name] of [["office", "School office"], ["finance", "Finance"], ["head", "Head of school"]] as const) {
          const role = roles.find((r) => r.name === name)!;
          expect(role, name).toBeDefined();
          const email = `${key}.${engine}@tessera-staff.dev`;
          const invited = ok(await owner.post<{ invite: { token: string } }>("/api/v1/users", { email, name, roleIds: [role.id] }), 201);
          const password = `${randomBytes(18).toString("base64url")}Aa1!`;
          ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
          const caller = new Caller(server.base, { origin: server.base });
          await caller.signInToScreens(email, password, KEY);
          // Every staff role needs a second factor (LA23): until it is set up the role grants nothing but the screens.
          await caller.setUpSecondFactor(password);
          staff[key] = caller;
        }
      }, 900_000);

      afterAll(async () => {
        await server?.stop();
      });

      /** Term 1 of 2026/27, its classes, and the money from the first of the month the term starts in, to today. */
      const scopeOf = async (): Promise<{ scope: ReportScope; all: Record<string, Row[]>; recorded: Set<number> }> => {
        const all: Record<string, Row[]> = {};
        for (const ref of ["terms", "classes", "courses", "payments", "enrolments", "attendance", "grades"]) all[ref] = await rows(ref);
        const term = all["terms"]!.find((t) => t["name"] === "Term 1" && t["school_year"] === "2026/27")!;
        const cls = (name: string) => all["classes"]!.find((c) => c["name"] === name)!;
        const b1 = cls("B1 Evenings"), teen = cls("Teen B1");
        const from = dayOf(term["starts_on"])!;
        const scope: ReportScope = {
          connectionId,
          table: (ref) => `${PREFIX}${ref}`,
          money: { from: `${from.slice(0, 8)}01`, to: dayOf(new Date().toISOString())! },
          term: { from, to: dayOf(term["ends_on"])! },
          attendanceClass: Number(b1["id"]),
          results: [
            { classId: Number(b1["id"]), courseId: Number(b1["course_id"]), passMark: 60 },
            { classId: Number(teen["id"]), courseId: Number(teen["course_id"]), passMark: 10 },
          ],
        };
        const recorded = new Set(all["courses"]!.filter((c) => c["kind"] === "recorded").map((c) => Number(c["id"])));
        return { scope, all, recorded };
      };

      /** Finance reads no attendance and no grades (T19b A8): the screen asks finance for neither. */
      const SCHOOLWORK = new Set(["attendance", "grades"]);
      const reads = (who: string) => (ref: string) => who !== "finance" || !SCHOOLWORK.has(ref);

      const ask = async (who: Caller, scope: ReportScope, may: (ref: string) => boolean = () => true): Promise<Record<string, Answer>> => {
        const queries = reportQueries(scope, may);
        const reply = ok(await who.post<{ results: Record<string, Answer> }>("/api/v1/widget-data/batch", { requests: Object.entries(queries).map(([instanceId, descriptor]) => ({ instanceId, descriptor })) }));
        return reply.results;
      };

      it("works out the sample's figures from its rows", async () => {
        const { scope, all } = await scopeOf();
        const expected = figuresFromRows(scope, all, dayOf);
        expect(expected.ways["office"]).toBe(22);
        expect(Object.keys(expected.attendance)).toHaveLength(8);
        expect(expected.sales).toBeGreaterThan(0);
        expect(expected.refunds.count).toBeGreaterThan(0);
      }, 120_000);

      for (const who of ["owner", "office", "finance", "head"]) {
        it(`answers every card for ${who === "owner" ? "the owner" : `a member of staff in "${who}"`}, with the figures the rows give`, async () => {
          const { scope, all, recorded } = await scopeOf();
          const answers = await ask(who === "owner" ? owner : staff[who]!, scope, reads(who));
          for (const [id, answer] of Object.entries(answers)) expect(answer.ok, `${id}: ${JSON.stringify(answer).slice(0, 400)}`).toBe(true);
          const results = Object.fromEntries(Object.entries(answers).map(([id, a]) => [id, (a as { result: unknown }).result]));
          const figures = figuresFromRows(scope, all, dayOf);
          expect(foldAnswers(scope, results, recorded)).toEqual(who === "finance" ? { ...figures, attendance: {}, results: {} } : figures);
        }, 120_000);
      }

      it("refuses finance the attendance and results cards, asked anyway (T19b A8)", async () => {
        const { scope } = await scopeOf();
        const answers = await ask(staff["finance"]!, scope);
        const schoolwork = Object.entries(answers).filter(([id]) => id === "attendance" || id.startsWith("results:"));
        expect(schoolwork.length).toBe(1 + scope.results.length);
        for (const [id, answer] of schoolwork) expect(JSON.stringify(answer), id).toContain("TABLE_FORBIDDEN");
      }, 120_000);
    });
  });
});
