/**
 * T17'S MAILS ON A BUILT ADMINIUM, ON EVERY ENGINE: each write a screen makes queues the school's mail to the people it
 * reaches (`src/manifest/mail.ts`), through the engine's producers and `each` (LA19). Nothing is sent: the sample's
 * addresses are on `example.com`, which Adminium never sends to; the rows in the outbox are what is checked.
 *
 * A sample row sends no mail (the engine's rule), so every row here is a new one written as the role that makes it.
 * Runs where `contract.test.ts` runs; four ports from `MAIL_PORT_BASE` (5111).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ENGINES, missing, serverVersion } from "../testing/contract-harness.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["MAIL_PORT_BASE"] ?? 5111);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
type Row = Record<string, unknown>;

describe.skipIf(why !== null)(`T17's mails on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let people: Row[];
      const named = (name: string) => people.find((p) => p["name"] === name)!;
      /** The outbox rows of a kind about one row, once the producers have run (they run after the write commits). */
      const queued = async (kind: string, link: string, id: unknown, least = 1): Promise<Row[]> => {
        const owner = await at.port("owner");
        for (let n = 0; n < 40; n += 1) {
          const rows = (await owner.rows("outbox")).filter((r) => r["kind"] === kind && String(r[link]) === String(id));
          if (rows.length >= least) return rows;
          await new Promise((r) => setTimeout(r, 250));
        }
        return [];
      };
      const to = (rows: Row[]) => rows.map((r) => people.find((p) => String(p["id"]) === String(r["person_id"]))?.["name"]).sort();

      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_mail_${engine}${SUFFIX}`);
        people = await (await at.port("owner")).rows("people");
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      // Until LA44 a mail's link would stop its row being removed, so these tables queue none (`mail.ts` DELETABLE).
      it.todo("a timetable change tells Teen B1's members, and Leo's guardian gets a copy (L3; LA44)");
      it.todo("a teacher's announcement to a class reaches each member, once (L10; LA44)");
      it.todo("a guardian link the office starts invites the guardian (K3; LA44)");
      it.todo("marking a student absent tells their guardian, not the student (K2; LA44)");

      it("a timetable change made and taken back leaves no mail behind it (the undo works until LA44 lets a link go)", async () => {
        const office = await at.port("office");
        const teen = (await office.rows("classes")).find((c) => c["name"] === "Teen B1")!;
        const change = await office.create("timetable_changes", { class_id: teen["id"], on_date: "2026-10-21", kind: "room", room: "Room 4", note: `contract ${engine}` });
        await new Promise((r) => setTimeout(r, 1000));
        expect((await (await at.port("owner")).rows("outbox")).filter((r) => String(r["change_id"]) === String(change["id"]))).toEqual([]);
        await office.remove("timetable_changes", change["id"]);
        expect((await office.rows("timetable_changes")).some((c) => c["id"] === change["id"])).toBe(false);
      });

      it("a certificate issued tells its holder (L11), and revoking it tells them the reason (T18's revoke)", async () => {
        const owner = await at.port("owner");
        const course = (await owner.rows("courses")).find((c) => c["title"] === "Business English Emails")!;
        const cert = await owner.create("certificates", { person_id: named("Aylin Demir")["id"], course_id: course["id"], title: "Certificate of completion", issued_on: "2026-10-13" });
        expect(to(await queued("certificate", "certificate_id", cert["id"]))).toEqual(["Aylin Demir"]);
        await owner.update("certificates", cert["id"], { revoked_at: new Date().toISOString(), revoked_reason: "Issued by mistake" });
        expect(to(await queued("certificate_revoked", "certificate_id", cert["id"]))).toEqual(["Aylin Demir"]);
      });
    });
  });
});
