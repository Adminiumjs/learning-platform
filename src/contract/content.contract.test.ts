/**
 * THE TEACHERS' CONTENT SCREENS ON A BUILT ADMINIUM, ON EVERY ENGINE (plan 92 T15a: E1–E5, E7).
 *
 * The Tessera install the staff contracts share (`testing/staffInstall.ts`): the teacher signs in as Daniel Okafor, the
 * assistant as Leonor Dias. Each screen's slice adds its writes here, made AS THE ROLE THAT MAKES THEM through the
 * screen's own functions and port; each refusal is checked as the role that may not.
 *
 * Runs where `contract.test.ts` runs; four ports from `CONTENT_PORT_BASE` (5051).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { scopesFor, todayFor } from "../lib/today.ts";
import { loadToday } from "../screens/staff/Today.tsx";
import { ENGINES, missing, serverVersion } from "../testing/contract-harness.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CONTENT_PORT_BASE"] ?? 5051);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ALL = { kind: "all" } as const;

describe.skipIf(why !== null)(`the content screens on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_content_${engine}${SUFFIX}`);
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      describe("E1 today", () => {
        it("the teacher: their own courses' needs, by name, through Adminium's cut", async () => {
          const port = await at.port("teacher");
          const me = port.me();
          const d = await loadToday(port);
          // Adminium gives a teacher their own courses alone: B1 Evenings and Teen B1 (the install lists Daniel there).
          expect(d.courses.map((c) => c["title"]).sort()).toEqual(["B1 Evenings — Term 1", "Business English Emails", "Meetings in English", "Teen B1 — 2026/27"]);
          expect(scopesFor(d, me).map((s) => s.label)).toEqual(expect.arrayContaining(["B1 Evenings — Term 1", "Teen B1 — 2026/27"]));
          const v = todayFor(d, me, ALL, port.today(), new Date().toISOString(), port.zone());
          expect(v.needs.find((n) => n.kind === "questions")).toMatchObject({ count: 3, names: ["Mei Lin", "Kenji Sato", "Tiago Almeida"] });
          expect(v.needs.find((n) => n.kind === "extensions")).toMatchObject({ count: 1, first: { name: "Chiara Bianchi" } });
          expect(v.needs.find((n) => n.kind === "grade")).toMatchObject({ count: 5, first: { name: "Tiago Almeida" } });
        });
        it("the assistant: B1 Evenings only, and never the reports or extensions", async () => {
          const port = await at.port("assistant");
          expect(port.me().role).toBe("assistant");
          await expect(port.rows("reports")).rejects.toThrow();
          const d = await loadToday(port);
          expect(d.classes.map((c) => c["name"])).toEqual(["B1 Evenings"]);
          const v = todayFor(d, port.me(), ALL, port.today(), new Date().toISOString(), port.zone());
          expect(v.needs.map((n) => n.kind)).toEqual(["grade", "questions"]);
        });
        it("the instructor reads no names (D50)", async () => {
          const port = await at.port("instructor");
          await expect(port.rows("people")).rejects.toThrow();
          const d = await loadToday(port);
          expect(d.people).toEqual([]);
        });
      });
    });
  });
});
