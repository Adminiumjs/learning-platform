/**
 * LEAVING WITH NO SIGN-IN, ON EVERY ENGINE: somebody who is not signed in withdraws from what they bought and cancels a
 * membership, through the port the pages use. The page is told the same whether or not the school knows the address; the
 * receipt arrives by e-mail with its moment; the office sees the withdrawal, the head takes the purchase back and the
 * course closes. A live membership ended by the form is `membership-withdrawal.contract.test.ts`'s.
 *
 * Runs where `contract.test.ts` runs; four ports from `LEAVE_PORT_BASE` (5131).
 */
import { createPublicClient } from "@adminiumjs/public-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TooMany, type LearnerPort } from "../data/port.ts";
import { publicSource } from "../data/publicSource.ts";
import { finish, loadNotices, mayTakeBack, meant, owed, sorted, takeBack } from "../screens/staff/Notices.tsx";
import { ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { openSchool, reachable, signIn } from "../testing/learners.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["LEAVE_PORT_BASE"] ?? 5131);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
type Row = Record<string, unknown>;

describe.skipIf(why !== null)(`leaving with no sign-in on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Tessera;
      let port: LearnerPort;
      let hugo: string;
      const rows = async (table: string): Promise<Row[]> => (await at.port("owner")).rows(table);
      const letters = async () => (await (await fetch(`${at.server.sink}/messages`)).json()) as { to: string[]; subject: string; text: string }[];
      const letterTo = (email: string, words: string) => until(async () => (await letters()).find((m) => JSON.stringify(m.to).includes(email) && JSON.stringify(m).includes(words)), `the letter to ${email}`, 600_000, 1_000);

      beforeAll(async () => {
        at = await installTessera(engine, PORT_BASE, `lp_leave_${engine}${SUFFIX}`);
        const school = await openSchool(at);
        port = publicSource(createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!);
        expect(await port.me()).toBeNull();
        hugo = await reachable(at, "Hugo Martins");
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("takes a withdrawal from a stranger and from a buyer, and says the same to both", async () => {
        const stranger = { name: "Nora Kay", contract: "Teen B1", email: `nora.${engine}@tessera-learners.dev` };
        const buyer = { name: "Hugo Martins", contract: "The course I bought", email: hugo };
        const key = crypto.randomUUID();
        const [first, second] = [await port.withdrawNotice(stranger, "en-US", crypto.randomUUID()), await port.withdrawNotice(buyer, "de-DE", key)];
        expect(Object.keys(first).sort()).toEqual(Object.keys(second).sort());
        for (const [receipt, sent] of [[first, stranger], [second, buyer]] as const) {
          expect(receipt).toMatchObject({ ...sent, number: expect.stringMatching(/^WD-\d{4}$/) as unknown });
          expect(Math.abs(Date.parse(receipt.receivedAt) - Date.now())).toBeLessThan(120_000);
        }
        // The same press again is the same withdrawal.
        expect((await port.withdrawNotice(buyer, "de-DE", key)).number).toBe(second.number);
        const kept = (await rows("withdrawal_notices")).filter((r) => r["email"] === hugo);
        expect(kept).toHaveLength(1);
        expect(kept[0]).toMatchObject({ order_ref: "The course I bought", scope: "all", language: "de-DE", order_id: null, number: second.number });

        const letter = JSON.stringify(await letterTo(hugo, second.number!));
        for (const words of ["Widerruf", "The course I bought", "Hugo Martins"]) expect(letter).toContain(words);
        expect(letter).not.toContain("{{");
        expect(JSON.stringify(await letterTo(stranger.email, first.number!))).toContain("Teen B1");
      }, 800_000);

      it("too often from one address is refused in its own words, and keeps nothing", async () => {
        const again = { name: "Hugo Martins", contract: "The same", email: hugo };
        await port.withdrawNotice(again, "en-US", crypto.randomUUID());
        await expect(port.withdrawNotice(again, "en-US", crypto.randomUUID())).rejects.toBeInstanceOf(TooMany);
        expect((await rows("withdrawal_notices")).filter((r) => r["email"] === hugo)).toHaveLength(2);
      }, 60_000);

      it("nobody reads the withdrawals from outside, and a teacher does not either", async () => {
        const school = await openSchool(at);
        const client = createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!;
        await expect(client.list("learning_platform_withdrawal_notices")).rejects.toMatchObject({ name: "PublicApiError" });
        await expect((await at.port("teacher")).rows("withdrawal_notices")).rejects.toThrow();
      }, 60_000);

      it("the office finds what is meant; only the head takes the purchase back, and the course closes; finance ticks it off", async () => {
        const buyer = await signIn(at, await openSchool(at), hugo);
        const course = String((await rows("courses")).find((c) => c["title"] === "Business English Emails")!["id"]);
        const lessons = async () => (await buyer.client.list<Row>("lessons", { limit: 200 }).catch((e: unknown) => ((e as { status?: number }).status === 403 ? { data: [] as Row[] } : Promise.reject(e)))).data.filter((l) => String(l["course_id"]) === course).length;
        expect(await lessons()).toBeGreaterThan(0);
        const office = await at.port("office");
        const seen = await loadNotices(office);
        const notice = sorted(seen.notices).waiting.find((n) => n["order_ref"] === "The course I bought")!;
        const found = meant(seen, notice);
        expect([found.person?.["name"], found.purchases.length]).toEqual(["Hugo Martins", 1]);
        const purchase = found.purchases[0]!;
        // What the screen says goes back is what Adminium worked out.
        expect([owed(purchase).back, owed(purchase).kept]).toEqual([Number(purchase["refund"]), Number(purchase["kept"])]);
        await expect(office.update("purchases", purchase["id"], { state: "withdrawn" })).rejects.toThrow();
        expect((await rows("purchases")).find((p) => String(p["id"]) === String(purchase["id"]))!["state"]).toBe("paid");
        // What the sender wrote stays as they wrote it.
        await expect(office.update("withdrawal_notices", notice["id"], { name: "Somebody else" })).rejects.toThrow();

        const [finance, head] = [await at.port("finance"), await at.port("head")];
        expect([office, finance, head].map(mayTakeBack)).toEqual([false, false, true]);
        await expect(finance.update("purchases", purchase["id"], { state: "withdrawn" })).rejects.toThrow("may enrol");
        await takeBack(head, notice, purchase);
        await finish(finance, notice, "Paid back by card.", purchase);
        const after = await loadNotices(office);
        expect(after.purchases.find((p) => String(p["id"]) === String(purchase["id"]))!["state"]).toBe("withdrawn");
        const done = after.notices.find((n) => String(n["id"]) === String(notice["id"]))!;
        expect([done["checked"], String(done["order_id"]), done["staff_note"]]).toEqual([true, String(purchase["id"]), "Paid back by card."]);
        expect(done["checked_at"]).not.toBeNull();
        const places = (await rows("enrolments")).filter((e) => String(e["purchase_id"]) === String(purchase["id"]));
        expect(places.length).toBeGreaterThan(0);
        // The place stays on record; what opens it is its purchase, which no longer does.
        for (const e of places) expect(Number(e["purchase_open"]), JSON.stringify(e)).toBe(0);
        expect(await lessons()).toBe(0);
      }, 120_000);

      it("a cancellation says the same to a member's address and to one nobody has, and both get a letter", async () => {
        const settings = ok(await at.owner.get<{ data: { tables: { settings: { id: string; version: number } }[] } }>("/api/v1/payments/memberships")).data.tables[0]!.settings;
        ok(await at.owner.patch("/api/v1/payments/memberships/settings", { id: settings.id, version: settings.version, change: { enabled: true, failedRule: "lock", ways: ["link"] } }));
        const member = await reachable(at, "Aylin Demir");
        const nobody = `nobody.${engine}@tessera-learners.dev`;
        const ask = { kind: "ordinary" as const, reason: null, contract: "Library", endsOn: null };
        const [known, unknown] = [await port.cancelByForm({ ...ask, name: "Aylin Demir", email: member }, "en-US"), await port.cancelByForm({ ...ask, name: "Nora Kay", email: nobody }, "en-US")];
        const shape = (r: object) => Object.entries(r).map(([k, v]) => [k, v === null ? null : typeof v]);
        expect(shape(known)).toEqual(shape(unknown));
        for (const r of [known, unknown]) {
          expect(Math.abs(Date.parse(r.receivedAt) - Date.now())).toBeLessThan(120_000);
          expect(r.sentTo).not.toBe(r.email);
        }
        await letterTo(member, "ancel");
        await letterTo(nobody, "ancel");
      }, 800_000);
    });
  });
});
