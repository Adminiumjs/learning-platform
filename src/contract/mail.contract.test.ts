/**
 * T17'S MAILS ON A BUILT ADMINIUM, ON EVERY ENGINE: each write a screen makes queues the school's mail to the people it
 * reaches (`src/manifest/mail.ts`), through the engine's producers, `each` (LA19) and `staff` (LA42). The mails by the
 * clock (LA41) are `mail.test.ts`'s: the clock is the engine's own proof. Nothing is sent: the sample's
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

      it("a timetable change tells Teen B1's members, and Leo's guardian gets a copy (L3)", async () => {
        const office = await at.port("office");
        const teen = (await office.rows("classes")).find((c) => c["name"] === "Teen B1")!;
        const members = (await office.rows("class_members")).filter((m) => m["class_id"] === teen["id"] && m["left_on"] == null);
        const change = await office.create("timetable_changes", { class_id: teen["id"], on_date: "2026-10-21", kind: "room", room: "Room 4", note: `contract ${engine}` });
        const rows = await queued("class_changed", "change_id", change["id"], members.length + 1);
        expect(rows.length).toBeGreaterThan(members.length);
        expect(to(rows)).toContain("Leo Santos");
        expect(to(rows)).toContain("Carla Santos");
        // Queued, or already passed over by the sender: the sample's addresses are on example.com, never sent to.
        expect(rows.every((r) => r["status"] === "queued" || r["status"] === "skipped")).toBe(true);
      });

      it("a timetable change taken back is removed, its mail and all: the mail lets go of the row (LA44)", async () => {
        const office = await at.port("office");
        const teen = (await office.rows("classes")).find((c) => c["name"] === "Teen B1")!;
        const change = await office.create("timetable_changes", { class_id: teen["id"], on_date: "2026-10-22", kind: "room", room: "Room 5", note: `undo ${engine}` });
        const rows = await queued("class_changed", "change_id", change["id"]);
        expect(rows.length).toBeGreaterThan(0);
        await office.remove("timetable_changes", change["id"]);
        expect((await office.rows("timetable_changes")).some((c) => c["id"] === change["id"])).toBe(false);
        const after = (await (await at.port("owner")).rows("outbox")).filter((r) => rows.some((x) => String(x["id"]) === String(r["id"])));
        expect(after.every((r) => r["change_id"] == null)).toBe(true);
      });

      it("a teacher's announcement to a class reaches each member once, and their guardians a copy (L10, LA40)", async () => {
        const teacher = await at.port("teacher");
        const teen = (await teacher.rows("classes")).find((c) => c["name"] === "Teen B1")!;
        const members = (await teacher.rows("class_members")).filter((m) => m["class_id"] === teen["id"] && m["left_on"] == null);
        const a = await teacher.create("announcements", { audience: "class", class_id: teen["id"], course_id: teen["course_id"], title: `Bring your log ${engine}`, body: "Bring your reading log.", sent_at: new Date().toISOString() });
        const rows = await queued("announcement", "announcement_id", a["id"], members.length + 1);
        const students = new Set(members.map((m) => String(m["person_id"])));
        expect(rows.filter((r) => students.has(String(r["person_id"])))).toHaveLength(members.length);
        expect(to(rows)).toContain("Carla Santos");
      });

      it("a guardian link the office starts invites the guardian (K3)", async () => {
        const office = await at.port("office");
        const guardian = await office.create("people", { name: `Rosa Lima ${engine}`, email: `rosa.${engine}@example.com`, state: "invited" });
        const link = await office.create("guardian_links", { guardian_id: guardian["id"], student_id: named("Leo Santos")["id"], state: "invited", started_by: "office", invite_ends_at: new Date(Date.now() + 14 * 86_400_000).toISOString() });
        people = await (await at.port("owner")).rows("people");
        const rows = await queued("guardian_invite", "guardian_link_id", link["id"]);
        expect(to(rows)).toEqual([`Rosa Lima ${engine}`]);
      });

      it("marking a student absent tells their guardian, not the student (K2)", async () => {
        const teacher = await at.port("teacher");
        const teen = (await teacher.rows("classes")).find((c) => c["name"] === "Teen B1")!;
        const session = (await teacher.rows("sessions")).find((s) => s["class_id"] === teen["id"] && s["state"] === "planned")!;
        const mark = await teacher.create("attendance", { session_id: session["id"], class_id: teen["id"], person_id: named("Leo Santos")["id"], session_at: session["starts_at"], mark: "absent" });
        const rows = await queued("absence", "attendance_id", mark["id"]);
        expect(to(rows)).toEqual(["Carla Santos"]);
      });

      it("a minor's ask for a course tells their guardian, whom the ask itself never names (K5)", async () => {
        const owner = await at.port("owner");
        const offer = (await owner.rows("offers"))[0]!;
        const ask = await owner.create("approvals", { student_id: named("Leo Santos")["id"], offer_id: offer["id"] });
        const rows = await queued("approval_asked", "approval_id", ask["id"]);
        expect(to(rows)).toEqual(["Carla Santos"]);
      });

      it("a post reported tells the course's teachers, at their own sign-in (T3, LA42)", async () => {
        const owner = await at.port("owner");
        const teen = (await owner.rows("courses")).find((c) => c["title"] === "Teen B1 — 2026/27")!;
        const post = await owner.create("posts", { course_id: teen["id"], person_id: named("Leo Santos")["id"], body: `A question ${engine}` });
        const report = await owner.create("reports", { post_id: post["id"], reporter_id: named("Aylin Demir")["id"], reason: "rude" });
        const rows = await queued("post_reported", "report_id", report["id"]);
        expect(rows.map((r) => r["to_address"])).toContain(`teacher.${engine}@tessera-staff.dev`);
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
