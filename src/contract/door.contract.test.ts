/**
 * THE DOOR A STRANGER MAKES AN ACCOUNT THROUGH, TRIED FROM OUTSIDE THE PAGES, ON EVERY ENGINE.
 *
 * What holds here is Adminium's: no page is asked. A new address and a known one get the same answer; the limits; that an
 * account nobody opened opens nothing and shows nowhere; that nobody is made a minor, of age, a guardian, staff or a seat's
 * holder by a stranger; and that somebody the school added is nobody else's.
 *
 * Runs where `contract.test.ts` runs; four ports from `DOOR_PORT_BASE` (5371).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { enrol, importStudents, loadAdmissions } from "../screens/staff/Admissions.tsx";
import { translator } from "../i18n/index.tsx";
import type { Row, StaffPort } from "../staff/port.ts";
import { ENGINES, missing, serverVersion, until } from "../testing/contract-harness.ts";
import { codeFor, emptySchool, joins, mails, publishedCourse, visitor, type EmptySchool, type Visitor } from "../testing/emptySchool.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["DOOR_PORT_BASE"] ?? 5371);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");
const str = (v: unknown) => String(v ?? "");

const answer = async (p: Promise<unknown>): Promise<string> =>
  p.then(
    (v) => `ok ${JSON.stringify(v)?.replace(/\d+/g, "n") ?? ""}`,
    (e: unknown) => `${str((e as { status?: number }).status)} ${str((e as { code?: string }).code)}`,
  );

describe.skipIf(why !== null)(`the school's door on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], n) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: EmptySchool;
      let owner: StaffPort;
      let quiet: Visitor;
      /** Adminium's own list, which hides nobody: the app's screens leave out who has not opened their account. */
      const everybody = async (): Promise<Row[]> => {
        const found: Row[] = [];
        for (const p of await owner.rows("people")) found.push(p);
        return found;
      };
      const sign = (v: Visitor, email: string, more: Row = {}) => v.client.create<Row>("sign_ups", { name: "Ada Stone", email, language: "en-US", came_by: "self", ...more });

      beforeAll(async () => {
        at = await emptySchool(engine, PORT_BASE + n * 4, `lp_door_${engine}${SUFFIX}`);
        owner = await at.port();
      }, 600_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      it("answers a known address as it answers a new one, and changes nothing of who has it", async () => {
        const office = await at.staff("office");
        const { course } = await publishedCourse(owner, "English A1", ["Hello"], { price: "90" });
        const cls = await owner.create("classes", { name: "A1 Mondays", course_id: course["id"], state: "planned" });
        const port = await office.port();
        await enrol(port, await loadAdmissions(port), { personId: null, name: "Nora Kay", email: "nora.kay@tessera-learners.dev", classId: str(cls["id"]), paid: "none", amount: "" }, t);
        const before = (await owner.rows("people")).find((p) => p["email"] === "nora.kay@tessera-learners.dev")!;
        const known = await answer(sign(visitor(at), "nora.kay@tessera-learners.dev", { name: "Somebody Else", language: "de-DE" }));
        const fresh = await answer(sign(visitor(at), "new.face@tessera-learners.dev"));
        expect(known).toBe(fresh);
        expect(fresh).toMatch(/^ok /);
        expect((await owner.rows("people")).find((p) => p["id"] === before["id"])).toEqual(before);
        // The code: asked for alike, and mailed to both.
        for (const email of ["nora.kay@tessera-learners.dev", "new.face@tessera-learners.dev"]) {
          const v = visitor(at);
          const after = (await mails(at.server)).length;
          expect(await answer(v.port.requestLink(email, "en-US"))).toMatch(/^ok/);
          expect(await codeFor(at.server, email, after)).toMatch(/^\d{6}$/);
        }
      }, 300_000);

      it("shows an account nobody opened to nobody as a student, and it opens nothing", async () => {
        await sign(visitor(at), "quiet.one@tessera-learners.dev");
        expect((await everybody()).some((p) => p["email"] === "quiet.one@tessera-learners.dev")).toBe(false);
        const waiting = await owner.unopened("quiet.one@tessera-learners.dev");
        expect(waiting).toMatchObject({ name: "Ada Stone", came_by: "self", age_confirmed: false, minor: false });
        // No session, no row: what it has is asked for with nothing, and with a made-up session.
        const v = visitor(at);
        expect(await v.port.me()).toBeNull();
        expect(await answer(v.client.list("people", { limit: 5 }))).not.toMatch(/Ada/);
      }, 120_000);

      it("is theirs with the code: the visit is written at once, and what they say of their age is their own", async () => {
        const v = visitor(at);
        const email = "quiet.one@tessera-learners.dev";
        const after = (await mails(at.server)).length;
        await v.port.requestLink(email, "en-US");
        expect(await v.port.verifyCode(email, await codeFor(at.server, email, after))).toEqual({ ok: true });
        // Nothing more asked of the page: the tab may be closed now.
        expect(await owner.unopened(email)).toBeNull();
        quiet = v;
        const me = (await owner.rows("people")).find((p) => p["email"] === email)!;
        expect(me).toMatchObject({ came_by: "self", waiting_since: null, age_confirmed: false });
        expect(await v.port.me()).toMatchObject({ name: "Ada Stone", ageConfirmed: false, minor: false });
        await v.port.confirmAge("minor");
        expect(await v.port.me()).toMatchObject({ ageConfirmed: true, minor: true });
        // A minor stays one: only the school takes it back.
        for (const values of [{ minor: false }, { age_confirmed: false }, { waiting_since: null }, { came_by: null }, { email: "x@tessera-learners.dev" }, { state: "active" }, { birth_date: "1980-01-01" }])
          expect(await answer(v.client.update("people#details", str(me["id"]), values)), JSON.stringify(values)).not.toMatch(/^ok/);
        // One visit a person, and nobody else's.
        expect(await answer(v.client.create("first_visits", {}))).not.toMatch(/^ok/);
        expect(await answer(v.client.create("first_visits", { person_id: 1 }))).not.toMatch(/^ok/);
      }, 120_000);

      it("a minor does not buy or join by themselves, whatever a page sends", async () => {
        const offer = (await owner.rows("offers"))[0]!;
        const minor = await joins(at, { name: "Ben Young", email: "ben.young@tessera-learners.dev" }, "minor", at.owner);
        expect(await answer(minor.client.create("purchases", { offer_id: offer["id"], sold_on: "page" }))).not.toMatch(/^ok/);
        expect(await owner.rows("purchases")).toEqual([]);
      }, 120_000);

      it("writes nothing but a name, an address and a language: no link, no role, no age, no seat", async () => {
        for (const more of [{ person_id: 1 }, { came_by: "seat" }, { came_by: "office" }, { seat_code: "AAAAAAAAAAAAAAAA" }, { seat_holder_id: 1 }, { minor: true }, { age_confirmed: true }, { state: "active" }, { language: "tlh" }, { name: "" }, { name: "See www.example.com" }, { email: "no address" }])
          expect(await answer(sign(visitor(at), "odd.one@tessera-learners.dev", more)), JSON.stringify(more)).not.toMatch(/^ok/);
        expect(await owner.unopened("odd.one@tessera-learners.dev")).toBeNull();
        // Nobody reads what others asked for, nor who has opened an account.
        for (const ref of ["sign_ups", "invitations", "staff", "seat_holders"]) expect(await answer(visitor(at).client.list(ref, { limit: 5 })), ref).not.toMatch(/tessera/);
      }, 120_000);

      it("asks for the human check, and refuses the sixth try for one address in a day", async () => {
        const { refs } = await visitor(at).client.config();
        const ref = Object.keys(refs).find((r) => /sign_ups/.test(r) && !refs[r]!.expose.includes("seat_holder_id"))!;
        const bare = await fetch(`${at.server.base}/api/v1/public/records/${ref}`, { method: "POST", headers: { authorization: `Bearer ${at.key}`, origin: at.server.base, "content-type": "application/json" }, body: JSON.stringify({ values: { name: "Bot", email: "bot@tessera-learners.dev", language: "en-US", came_by: "self" } }) });
        expect([bare.status, str(((await bare.json()) as { error?: { code?: string } }).error?.code)]).toEqual([403, "PUBLIC_PROOF_REQUIRED"]);
        const tries: string[] = [];
        for (let i = 0; i < 6; i += 1) tries.push((await answer(sign(visitor(at), i % 2 === 0 ? "often@tessera-learners.dev" : " Often@Tessera-Learners.dev "))).slice(0, 3));
        expect(tries).toEqual(["ok ", "ok ", "ok ", "ok ", "ok ", "409"]);
      }, 300_000);

      it("somebody the office adds who had asked for an account is the school's: what was typed is replaced, and they are invited once", async () => {
        await sign(visitor(at), "iris.b@tessera-learners.dev", { name: "Wrong Name" });
        const office = await (await at.staff("office")).port();
        const cls = (await office.rows("classes"))[0]!;
        const after = (await mails(at.server)).length;
        const made = await enrol(office, await loadAdmissions(office), { personId: null, name: "Iris Bell", email: "Iris.B@tessera-learners.dev", classId: str(cls["id"]), paid: "none", amount: "" }, t);
        const row = (await office.rows("people")).find((p) => p["email"] === "iris.b@tessera-learners.dev")!;
        expect(row).toMatchObject({ id: made.person["id"], name: "Iris Bell", state: "invited", waiting_since: null });
        const invites = async () => (await mails(at.server)).slice(after).filter((m) => m.to.some((to) => to.includes("iris.b@")));
        await until(async () => ((await invites()).length > 0 ? true : undefined), "the invitation");
        await new Promise((r) => setTimeout(r, 3_000));
        expect(await invites()).toHaveLength(1);
      }, 240_000);

      it("a file of students invites the new ones once each, and takes over who was waiting", async () => {
        await sign(visitor(at), "file.two@tessera-learners.dev", { name: "Typed Wrong" });
        const office = await (await at.staff("office")).port();
        const after = (await mails(at.server)).length;
        const done = await importStudents(office, "name,email\nFile One,file.one@tessera-learners.dev\nFile Two,file.two@tessera-learners.dev\nNora Kay,nora.kay@tessera-learners.dev\n", "", true, new Date().toISOString());
        expect(done.invited).toBe(2);
        const named = (await office.rows("people")).filter((p) => str(p["email"]).startsWith("file."));
        expect(named.map((p) => [p["name"], p["state"]]).sort()).toEqual([["File One", "invited"], ["File Two", "invited"]]);
        const to = async (who: string) => (await mails(at.server)).slice(after).filter((m) => m.to.some((x) => x.includes(who))).length;
        await until(async () => ((await to("file.one")) > 0 && (await to("file.two")) > 0 ? true : undefined), "both invitations");
        await new Promise((r) => setTimeout(r, 3_000));
        expect([await to("file.one"), await to("file.two"), await to("nora.kay")]).toEqual([1, 1, 0]);
      }, 240_000);

      it("an invitation to a seat makes an account for the address it was sent to, with the door shut, and for no other", async () => {
        const [settings] = await owner.rows("settings");
        await owner.update("settings", settings!["id"], { sign_up: "school" });
        try {
          expect(await answer(sign(visitor(at), "shut.out@tessera-learners.dev"))).toBe("403 PUBLIC_SWITCHED_OFF");
          const offer = (await owner.rows("offers"))[0]!;
          const buyer = (await owner.rows("people")).find((p) => p["name"] === "Nora Kay")!;
          const seat = await owner.create("seats", { company: "Harbour Ltd", buyer_id: buyer["id"], offer_id: offer["id"], count: 2 });
          await owner.update("seats", seat["id"], { state: "open" });
          const after = (await mails(at.server)).length;
          const holder = await owner.create("seat_holders", { seat_id: seat["id"], email: "kim.h@tessera-learners.dev", invited_at: new Date().toISOString() });
          const mail = await until(async () => (await mails(at.server)).slice(after).find((m) => m.to.some((to) => to.includes("kim.h@"))), "the seat's invitation");
          const [, id, code] = /\/seat\/(\d+)-([A-Za-z0-9]{16})/.exec(mail.text)!;
          expect(id).toBe(str(holder["id"]));
          const other = visitor(at).port.makeAccount({ name: "Not Kim", email: "not.kim@tessera-learners.dev", language: "en-US", seat: code! });
          await expect(other).rejects.toThrow();
          await expect(visitor(at).port.makeAccount({ name: "Kim", email: "kim.h@tessera-learners.dev", language: "en-US", seat: "AAAAAAAAAAAAAAAA" })).rejects.toThrow();
          expect(await owner.unopened("not.kim@tessera-learners.dev")).toBeNull();
          const kim = await joins(at, { name: "Kim Hale", email: "kim.h@tessera-learners.dev", seat: code! });
          // Somebody else, signed in, can't take it with the link.
          expect(await quiet.port.takeSeat(id!)).toBe(false);
          expect(await kim.port.takeSeat(id!)).toBe(true);
          const me = (await owner.rows("people")).find((p) => p["email"] === "kim.h@tessera-learners.dev")!;
          expect((await owner.rows("seat_holders")).find((h) => str(h["id"]) === id)).toMatchObject({ person_id: me["id"] });
          // Used once: its code makes no second account. (MySQL rounds the moment it was taken to a whole second.)
          await new Promise((r) => setTimeout(r, 1_500));
          await expect(visitor(at).port.makeAccount({ name: "Kim", email: "kim.h@tessera-learners.dev", language: "en-US", seat: code! })).rejects.toThrow();
        } finally {
          await owner.update("settings", settings!["id"], { sign_up: "anybody" });
        }
      }, 300_000);

      it("one visitor asks for so many accounts an hour and no more, each for another address", async () => {
        const tries: string[] = [];
        while (tries.length < 21 && (tries.at(-1) ?? "ok").startsWith("ok")) tries.push((await answer(sign(visitor(at), `many.${String(tries.length)}@tessera-learners.dev`))));
        // Two limits of the visitor's own, whichever is reached first: so many requests a minute (429), twenty accounts an
        // hour (409). The school's own, three hundred an hour, is far off.
        expect(tries.at(-1), `after ${String(tries.length)}`).toMatch(/^(429|409 PUBLIC_LIMIT_REACHED)/);
        // Past the minute, the hour holds; and nobody else is kept out by it.
        const held = await until(async () => { const said = await answer(sign(visitor(at), `many.more.${String(Date.now())}@tessera-learners.dev`)); return said.startsWith("409") ? said : undefined; }, "the visitor's hour used up", 240_000, 5_000);
        expect(held).toBe("409 PUBLIC_LIMIT_REACHED");
        if (process.platform === "linux") expect(await answer(sign(visitor(at, undefined, undefined, "127.0.0.2"), "many.elsewhere@tessera-learners.dev"))).toMatch(/^ok/);
        // Nobody else's account is touched by it, and who waits is still nobody's student.
        expect((await owner.rows("people")).some((p) => str(p["email"]).startsWith("many."))).toBe(false);
      }, 300_000);
    });
  });
});
