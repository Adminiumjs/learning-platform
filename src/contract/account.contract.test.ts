/**
 * WHAT BECOMES OF AN ACCOUNT, ON EVERY ENGINE.
 *
 * Too young, said after signing in: an account they made themselves goes, one the school made stays and says so. Blocked
 * is blocked, for an open session too. An account nobody opened goes after seven days, and no other. What a person's
 * download holds. And a seat's code is good for the address it was mailed to, once.
 *
 * Runs where `contract.test.ts` runs; four ports an engine from `ACCOUNT_PORT_BASE` (5621).
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Row, StaffPort } from "../staff/port.ts";
import { ENGINES, missing, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { codeFor, emptySchool, joins, mails, publishedCourse, visitor, type EmptySchool, type Visitor } from "../testing/emptySchool.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["ACCOUNT_PORT_BASE"] ?? 5621);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const CLOCK = join(dirname(fileURLToPath(import.meta.url)), "..", "testing", "clock.mjs");
const DAY = 86_400_000;
const str = (v: unknown) => String(v ?? "");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const answer = (p: Promise<unknown>) => p.then((v) => `ok ${JSON.stringify(v) ?? ""}`, (e: { status?: number; code?: string }) => `${str(e.status)} ${str(e.code)}`);

/** The files of a zip, by name: read from its directory, as the download is streamed. */
function unzipped(zip: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n -= 1) {
    const [method, size, name, extra, comment, at] = [zip.readUInt16LE(p + 10), zip.readUInt32LE(p + 20), zip.readUInt16LE(p + 28), zip.readUInt16LE(p + 30), zip.readUInt16LE(p + 32), zip.readUInt32LE(p + 42)];
    const start = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
    const data = zip.subarray(start, start + size);
    files[zip.toString("utf8", p + 46, p + 46 + name)] = (method === 0 ? data : inflateRawSync(data)).toString("utf8");
    p += 46 + name + extra + comment;
  }
  return files;
}

describe.skipIf(why !== null)(`an account on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], n) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: EmptySchool;
      let owner: StaffPort;
      let course: Row;
      let offer: Row;
      const clock = mkdtempSync(join(tmpdir(), "learning-clock-"));
      const sets = (ms: number) => writeFileSync(join(clock, "ahead"), String(ms));
      /** Two minutes on: the page counts how often one address asks for codes, and this script plays everybody. */
      let ahead = 0;
      const later = async () => {
        sets((ahead += 120_000));
        await wait(300);
      };
      const joined = async (who: Parameters<typeof joins>[1], age?: Parameters<typeof joins>[2]) => {
        await later();
        return joins(at, who, age);
      };
      const person = async (email: string) => (await owner.rows("people")).find((p) => p["email"] === email);
      const sign = (v: Visitor, email: string) => v.client.create<Row>("sign_ups", { name: "Ada Stone", email, language: "en-US", came_by: "self" });
      /** Signs in with a mailed code, or says that none came. */
      const signsIn = async (v: Visitor, email: string): Promise<boolean> => {
        await later();
        const after = (await mails(at.server)).length;
        await v.port.requestLink(email, "en-US");
        const code = await Promise.race([codeFor(at.server, email, after), wait(8_000).then(() => null)]);
        return code !== null && (await v.port.verifyCode(email, code)).ok;
      };

      beforeAll(async () => {
        sets(0);
        at = await emptySchool(engine, PORT_BASE + n * 4, `lp_account_${engine}${SUFFIX}`, { env: { CONTRACT_CLOCK: join(clock, "ahead"), NODE_OPTIONS: `--import=${CLOCK}` } });
        owner = await at.port();
        ({ course } = await publishedCourse(owner, "English A1", ["Hello"], { price: "90", course: { free_signup: true } }));
        offer = (await owner.rows("offers"))[0]!;
      }, 600_000);
      afterAll(async () => {
        await at?.server.stop();
        rmSync(clock, { recursive: true, force: true });
      });

      it("too young: an account they made themselves is erased, and its address signs in no more", async () => {
        const email = "little@tessera-learners.dev";
        const v = await joined({ name: "Little One", email }, null);
        const me = (await v.port.me())!.id;
        expect(await v.port.tooYoung()).toBe("erased");
        expect(await v.port.me().catch(() => null)).toBeNull();
        for (const table of ["people", "sign_ups", "first_visits", "invitations", "outbox"]) expect(JSON.stringify(await owner.rows(table)), table).not.toMatch(/little@|Little One/i);
        const left = (await owner.rows("people")).find((p) => str(p["id"]) === me);
        expect([left?.["email"] ?? null, left?.["birth_date"] ?? null]).toEqual([null, null]);
        expect(await signsIn(visitor(at), email)).toBe(false);
      }, 200_000);

      it("too young: an account the school made, or one that holds a course, stays, and the school's list says so", async () => {
        const email = "ben.young@tessera-learners.dev";
        const added = await owner.create("people", { name: "Ben Young", email, state: "invited" });
        const ben = visitor(at);
        expect(await signsIn(ben, email)).toBe(true);
        expect(await ben.port.tooYoung()).toBe("told");
        expect(await ben.port.me().catch(() => null)).toBeNull();
        expect(await person(email)).toMatchObject({ id: added["id"], name: "Ben Young", too_young: true, age_confirmed: false });
        // Only said, never taken back from a page: the school decides.
        expect(await signsIn(ben, email)).toBe(true);
        expect(await answer(ben.client.update("people#details", str(added["id"]), { too_young: false }))).not.toMatch(/^ok/);

        const own = await joined({ name: "Ida Free", email: "ida@tessera-learners.dev" }, null);
        await owner.create("enrolments", { person_id: Number((await own.port.me())!.id), course_id: course["id"], way: "office", written_by: "staff", starts_at: new Date().toISOString(), state: "active" });
        expect(await own.port.tooYoung()).toBe("told");
        expect(await person("ida@tessera-learners.dev")).toMatchObject({ name: "Ida Free", too_young: true });
      }, 200_000);

      it("blocked is blocked: the open session ends, no code opens another, and a stranger can't tell", async () => {
        const email = "eve@tessera-learners.dev";
        const eve = await joined({ name: "Eve Moss", email });
        expect(await eve.port.enrol({ way: "free", courseId: str(course["id"]) })).toMatchObject({ kind: "opened" });
        const [lesson] = await owner.rows("lessons");
        const me = (await eve.port.me())!.id;
        await owner.update("people", me, { state: "blocked" });
        expect(await eve.port.me().catch(() => null)).toBeNull();
        // Adminium asks once a minute whose session it is, and ends this one: then nothing is read or written by it.
        await later();
        expect(await answer(eve.client.list("enrolments", { limit: 5 }))).not.toMatch(/^ok .*course_id/);
        expect(await answer(eve.port.lesson(str(lesson!["id"])))).not.toMatch(/^ok/);
        expect(await answer(eve.client.update("people#name", me, { name: "Still Here" }))).not.toMatch(/^ok/);
        expect(await answer(eve.client.create("progress", { lesson_id: lesson!["id"] }))).not.toMatch(/^ok/);
        await later();
        // Asked for a code, or for an account with that address: the answer anybody gets, and nothing opens.
        const stranger = visitor(at);
        expect(await answer(stranger.port.requestLink(email, "en-US"))).toBe(await answer(visitor(at).port.requestLink("nobody.at.all@tessera-learners.dev", "en-US")));
        const plain = (said: string) => said.replace(/\d+/g, "n");
        expect(plain(await answer(sign(visitor(at), email)))).toBe(plain(await answer(sign(visitor(at), "fresh.face@tessera-learners.dev"))));
        expect(await signsIn(stranger, email)).toBe(false);
        expect(await person(email)).toMatchObject({ id: Number(me), name: "Eve Moss", state: "blocked" });
        // Let back in, they sign in as before.
        await owner.update("people", me, { state: "active" });
        // (An address is sent three codes in a quarter of an hour, and no more.)
        ahead += 3_600_000;
        expect(await signsIn(visitor(at), email)).toBe(true);
      }, 300_000);

      it("a seat's code is good for the address it was mailed to, and for nobody else's seat", async () => {
        const buyer = (await person("eve@tessera-learners.dev"))!;
        const seat = await owner.create("seats", { company: "Harbour Ltd", buyer_id: buyer["id"], offer_id: offer["id"], count: 2 });
        await owner.update("seats", seat["id"], { state: "open" });
        const invited = async (email: string) => {
          const after = (await mails(at.server)).length;
          const holder = await owner.create("seat_holders", { seat_id: seat["id"], email, invited_at: new Date().toISOString() });
          const mail = await until(async () => (await mails(at.server)).slice(after).find((m) => m.to.some((to) => to.includes(email))), `the invitation for ${email}`);
          return { id: str(holder["id"]), code: /\/seat\/\d+-([A-Za-z0-9]{16})/.exec(mail.text)![1]! };
        };
        const kim = await invited("kim.h@tessera-learners.dev");
        const lee = await invited("lee.w@tessera-learners.dev");
        await later();
        const asks = (email: string, seat: string) => visitor(at).port.makeAccount({ name: "Kim Hale", email, language: "en-US", seat });
        // Each other's, somebody else's address, nobody's.
        for (const [email, code] of [["kim.h@tessera-learners.dev", lee.code], ["lee.w@tessera-learners.dev", kim.code], ["mallory@tessera-learners.dev", kim.code], ["kim.h@tessera-learners.dev", ""]] as const) await expect(asks(email, code), `${email} ${code}`).rejects.toThrow();
        const holder = await joined({ name: "Kim Hale", email: "kim.h@tessera-learners.dev", seat: kim.code });
        expect(await holder.port.takeSeat(lee.id)).toBe(false);
        expect(await holder.port.takeSeat(kim.id)).toBe(true);
        await wait(1_500);
        await expect(asks("kim.h@tessera-learners.dev", kim.code)).rejects.toThrow();
        await expect(asks("mallory@tessera-learners.dev", kim.code)).rejects.toThrow();
        // Taken back by the school, it is nobody's.
        await owner.update("seat_holders", lee.id, { removed_at: new Date().toISOString() });
        await wait(1_500);
        await expect(asks("lee.w@tessera-learners.dev", lee.code)).rejects.toThrow();
        expect(await owner.unopened("lee.w@tessera-learners.dev")).toBeNull();
      }, 300_000);

      it("a person's download holds their record, how they signed up and what they were sent, and nobody else's", async () => {
        const ada = await joined({ name: "Ada Stone", email: "ada@tessera-learners.dev" });
        await ada.port.enrol({ way: "free", courseId: str(course["id"]) });
        const { data: asked } = ok(await at.owner.post<{ data: { id: string } }>("/api/v1/privacy/exports", { address: "ada@tessera-learners.dev" }), 202);
        await until(async () => (ok(await at.owner.get<{ data: { status: string } }>(`/api/v1/privacy/exports/${asked.id}`)).data.status === "ready" ? true : undefined), "the download", 60_000, 1_000);
        const sent = await at.owner.fetcher()(`/api/v1/privacy/exports/${asked.id}/download`);
        const files = unzipped(Buffer.from(await sent.arrayBuffer()));
        const names = Object.keys(files);
        for (const table of ["people", "sign-ups", "outbox"]) expect(names.some((f) => f.replaceAll("_", "-").includes(table)), `${table} in ${names.join()}`).toBe(true);
        const all = Object.values(files).join("\n");
        expect(all).toContain("ada@tessera-learners.dev");
        expect(all).not.toMatch(/kim\.h@|lee\.w@|eve@|ben\.young@/);
      }, 200_000);

      it("an account nobody opened goes after seven days; one that was opened stays, and so does whom the school added", async () => {
        for (const email of ["never.opened@tessera-learners.dev", "opened.once@tessera-learners.dev"]) await sign(visitor(at), email);
        // Opened with the code, and the tab closed before a word about their age.
        expect(await signsIn(visitor(at), "opened.once@tessera-learners.dev")).toBe(true);
        await owner.create("people", { name: "Added Here", email: "added.here@tessera-learners.dev", state: "invited" });
        const before = (await owner.rows("people")).length;
        expect(await owner.unopened("never.opened@tessera-learners.dev")).not.toBeNull();
        /** To three o'clock of a night to come, when Adminium goes over what it keeps; then signed in again. */
        const night = async (days: number) => {
          const then = new Date(Date.now() + days * DAY);
          then.setUTCHours(3, 5, 0, 0);
          sets((ahead = then.getTime() - Date.now()));
          await wait(1_000);
          await at.signIn();
          owner = await at.port();
          const swept = async () => ok(await at.owner.get<{ data: { state: string; at: number | null } }>("/api/v1/privacy/records/sweep")).data;
          await until(async () => ((await swept()).at ?? 0) > then.getTime() - 600_000 ? swept() : undefined, `the night ${String(days)} days on`, 150_000, 2_000);
        };
        // The first night Adminium learns what this school keeps; nobody has waited seven days.
        await night(1);
        expect(await owner.unopened("never.opened@tessera-learners.dev")).not.toBeNull();
        await night(9);
        expect(await owner.unopened("never.opened@tessera-learners.dev")).toBeNull();
        expect(JSON.stringify(await owner.rows("sign_ups"))).not.toContain("never.opened@");
        expect((await owner.rows("people")).length).toBe(before);
        for (const email of ["opened.once@tessera-learners.dev", "added.here@tessera-learners.dev", "ada@tessera-learners.dev"]) expect(await person(email), email).toBeDefined();
        sets(0);
      }, 600_000);
    });
  });
});
