/**
 * A LESSON'S FILM ON THE SCHOOL'S VIDEO SERVICE, ON A BUILT ADMINIUM, ON EVERY ENGINE (W8 T21).
 *
 * E4 sends a film as the head of school: its row first, then the film straight to the service (a pretend one,
 * `testing/filmService.ts`); the service says it is ready; the learner's lesson page is handed a stream to play, and a
 * person who doesn't hold the course is not. Hours used up: the lesson keeps the film it had.
 *
 * Needs an Adminium with a video service (0.4.8 or later). Runs where `contract.test.ts` runs; four ports from
 * `FILM_PORT_BASE` (5301).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { translator } from "../i18n/index.tsx";
import { loadLesson, readFilm, uploadMedia } from "../screens/staff/LessonEditor.tsx";
import type { Row, StaffPort } from "../staff/port.ts";
import { ENGINES, missing, serverVersion } from "../testing/contract-harness.ts";
import { filmService, type FilmService } from "../testing/filmService.ts";
import { openSchool, reachable, signIn, type School } from "../testing/learners.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["FILM_PORT_BASE"] ?? 5301);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const t = translator("en-US");

describe.skipIf(why !== null)(`a lesson's film on the video service${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let service: FilmService;
      let at: Tessera;
      let school: School;
      let head: StaffPort;
      let lesson: Row;
      const videos = async () => (await loadLesson(head, lesson["id"])).media.filter((m) => m["kind"] === "video" || m["kind"] === "video_link");

      beforeAll(async () => {
        service = await filmService();
        at = await installTessera(engine, PORT_BASE, `lp_film_${engine}${SUFFIX}`, { env: service.env });
        school = await openSchool(at);
        head = await at.port("head");
        const course = (await head.rows("courses")).find((c) => c["title"] === "Spanish Starter")!;
        lesson = (await head.rows("lessons")).find((l) => String(l["course_id"]) === String(course["id"]) && l["opens_at"] == null)!;
      }, 900_000);
      afterAll(async () => {
        await at?.server.stop();
        await service?.close();
      });

      it("E4 sends it to the service without the session; its learner plays the stream, nobody else", async () => {
        const row = await uploadMedia(head, await loadLesson(head, lesson["id"]), new Blob(["film"], { type: "video/mp4" }), "film.mp4", "video", t);
        expect(String(row["file"])).toMatch(/^vid_/);
        expect((await videos()).map((m) => String(m["id"]))).toEqual([String(row["id"])]);
        expect(service.sent).toMatchObject([{ bytes: "film", credentials: false }]);
        expect(["waiting", "processing"]).toContain((await readFilm(head, row))?.state);

        expect(await service.ready(at.server.base, service.sent[0]!.assetId, 62)).toBe(200);
        expect(await readFilm(head, row)).toEqual({ state: "ready", seconds: 62 });
        expect(Number((await videos())[0]!["seconds"])).toBe(62);

        const aylin = await signIn(at, school, await reachable(at, "Aylin Demir"));
        const { video } = await aylin.port.lesson(String(lesson["id"]));
        expect(video).toMatchObject({ seconds: 62, url: null, film: { id: String(row["id"]) } });
        const link = await video!.film!.link(video!.film!.id);
        expect(link.kind).toBe("provider");
        expect(JSON.stringify(link)).toContain(".m3u8");
        // A visitor to the school's pages, signed in as nobody.
        const { createPublicClient } = await import("@adminiumjs/public-client");
        const visitor = createPublicClient({ baseUrl: at.server.base, publishableKey: school.key, fetch: school.fetch })!;
        expect(await visitor.mediaLink("lesson_media", String(row["id"]), "file").then(() => "allowed", () => "refused")).toBe("refused");
      }, 240_000);

      it("the hours used up: said so, and the lesson keeps the film it had", async () => {
        const before = await videos();
        service.full = true;
        await expect(uploadMedia(head, await loadLesson(head, lesson["id"]), new Blob(["new"], { type: "video/mp4" }), "new.mp4", "video", t)).rejects.toThrow(t("e4.film.hours"));
        expect((await videos()).map((m) => m["file"])).toEqual(before.map((m) => m["file"]));
        expect(service.sent).toHaveLength(1);
      }, 120_000);
    });
  });
});
