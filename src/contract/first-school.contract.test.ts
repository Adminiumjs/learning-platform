/**
 * A SCHOOL THAT STARTS WITHOUT THE SAMPLE, ON A BUILT ADMINIUM, ON EVERY ENGINE.
 *
 * Every other contract starts from the sample, whose settings row is complete. Here there is none: up to 0.2.7 step 2 of
 * "Set up" was refused for a release hour it never asked for. A school stuck there is updated in place, and goes on: its
 * settings, a first course with a price, a class, and a first learner.
 *
 * Runs where `contract.test.ts` runs; four ports from `FIRST_SCHOOL_PORT_BASE` (5311).
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { offerOf, waitingOffer, waysFormOf } from "../lib/courses.ts";
import { enrol, loadAdmissions } from "../screens/staff/Admissions.tsx";
import { loadCourses, moveCourse, saveWays } from "../screens/staff/Courses.tsx";
import { saveStep, type StepInput } from "../screens/staff/SetUp.tsx";
import { liveStaff } from "../staff/liveStaff.ts";
import type { Row, StaffPort } from "../staff/port.ts";
import { appBundle, boot, Caller, ENGINES, missing, ok, serverVersion, type Server } from "../testing/contract-harness.ts";
import { releasedApp } from "../testing/released.ts";
import { ADMIN, KEY, ZONE } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["FIRST_SCHOOL_PORT_BASE"] ?? 5311);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const FROM = "0.2.7";
const t = translator("en-US");

describe.skipIf(why !== null)(`a school without the sample on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let owner: Caller;
      let port: StaffPort;
      const signIn = async () => {
        owner = new Caller(server.base, { origin: server.base });
        await owner.signIn(ADMIN.email, ADMIN.password);
        const screens = new Caller(server.base, { origin: server.base });
        await screens.signInToScreens(ADMIN.email, ADMIN.password, KEY);
        const config = async () => parseStaffConfig(ok(await screens.get(`/apps/${KEY}/staff/surface-config.json`)))!;
        port = liveStaff(await config(), async () => (await config()).csrfToken ?? null, screens.fetcher());
      };
      const step = async (n: 2 | 3, course: StepInput["course"]): Promise<unknown> => {
        const form: StepInput["form"] = { name: "Quay School", country: "PT", zone: ZONE, currency: "EUR", minimumAge: "16", ageOfMajority: "18", signUp: "anybody" };
        return saveStep(port, n, { parts: port.modules(), form, course, settings: {}, made: null }, t);
      };

      beforeAll(async () => {
        server = await boot(engine, PORT_BASE, `lp_first_${engine}${SUFFIX}`);
        owner = new Caller(server.base, { origin: server.base });
        await owner.signIn(ADMIN.email, ADMIN.password);
        const connectionId = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
        ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: "EUR" }));
        const app = await releasedApp(FROM);
        expect([200, 201]).toContain((await owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer)).status);
        const body = { key: KEY, version: app.version, connectionId };
        const { plan } = ok(await owner.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body));
        ok(await owner.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, modules: { academy: true, school: true } }));
        await signIn();
      }, 600_000);
      afterAll(async () => {
        await server?.stop();
      });

      it(`is stuck on ${FROM}: its first settings are refused for the release hour`, async () => {
        expect(await port.rows("settings")).toEqual([]);
        // What step 2 of 0.2.7 sent.
        await expect(port.create("settings", { school_name: "Quay School", country: "PT", zone: ZONE, currency: "EUR", minimum_age: 16, age_of_majority: 18 })).rejects.toThrow();
        expect(await port.rows("settings")).toEqual([]);
      }, 60_000);

      it("goes on once it is updated in place: settings, a course with a price, a class, a first learner", async () => {
        const next = appBundle();
        expect([200, 201]).toContain((await owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(next.integrity)}`, next.buffer)).status);
        const updated = await owner.post(`/api/v1/apps/${KEY}/update`, { publicWider: true, publicAccess: true });
        expect(updated.status, JSON.stringify(updated.body).slice(0, 2_000)).toBe(200);
        await signIn();

        // Next, Back, Next: the page holds the settings it opened with, none, both times.
        await step(2, { title: "", kind: "recorded", way: "free" });
        await step(2, { title: "", kind: "recorded", way: "free" });
        expect(await port.rows("settings")).toMatchObject([{ school_name: "Quay School", currency: "EUR", release_time: "07:00" }]);
        await step(3, { title: "English A1", kind: "recorded", way: "paid" });
        const [course] = (await port.rows("courses")) as [Row];
        expect(course).toMatchObject({ title: "English A1", state: "draft" });
        // The price as the course's page saves it, then published: it goes on sale with the course.
        const courses = await loadCourses(port);
        await saveWays(port, courses, course, { ...waysFormOf(course, offerOf(courses.offers!, course), []), price: "49" }, t);
        expect(await port.rows("offers")).toMatchObject([{ state: "draft" }]);
        await moveCourse(port, course, "published", waitingOffer(await port.rows("offers"), course));
        expect((await port.rows("offers")).map((o) => [Number(o["price"]), o["state"]])).toEqual([[49, "on_sale"]]);
        const cls = await port.create("classes", { name: "A1 Mondays", course_id: course["id"], state: "planned" });
        const made = await enrol(port, await loadAdmissions(port), { personId: null, name: "Nora Kay", email: `nora.${engine}@tessera-learners.dev`, classId: String(cls["id"]), paid: "bank", amount: "49" }, t);
        expect(made.enrolment).toMatchObject({ state: "active", way: "office" });
        expect(made.payment).toMatchObject({ currency: "EUR" });
      }, 400_000);
    });
  });
});
