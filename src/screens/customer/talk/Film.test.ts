/** S8's film: what the player asks of the port, and the captions it offers. */
import { describe, expect, it } from "vitest";

import type { LessonFilm } from "../../../data/port.ts";
import { filmCaptions, filmClient } from "./Film.tsx";

const asked: string[] = [];
const film: LessonFilm = {
  id: "7",
  link: async (mediaId) => (asked.push(mediaId), { url: `/f/${mediaId}` }) as never,
  captions: [{ id: "8", language: "en" }, { id: "9", language: "pt-PT" }, { id: "10", language: "not a tag" }],
};

describe("the lesson's film", () => {
  it("asks the film's link by its row, and a captions track's by its own", async () => {
    const client = filmClient(film, { read: () => 0, keep: () => undefined });
    await client.mediaLink("lesson_media", "7", "file");
    await client.mediaLink("lesson_media", "7", filmCaptions(film, "en-US")[1]!.column);
    expect(asked).toEqual(["7", "9"]);
  });
  it("starts at the school's own place, and keeps it there", async () => {
    const kept: number[] = [];
    const client = filmClient(film, { read: () => 402, keep: (s) => kept.push(s) });
    expect(await client.mediaPositions!("lesson_media", ["7"])).toEqual([{ ref: "lesson_media", rowId: "7", column: "file", seconds: 402, updatedAt: 0 }]);
    await client.saveMediaPositions!([{ ref: "lesson_media", rowId: "7", column: "file", seconds: 417 }] as never);
    expect(kept).toEqual([417]);
  });
  it("names each captions track in the page's language, the page's own shown first", () => {
    const tracks = filmCaptions(film, "pt-BR");
    expect(tracks.map((c) => c.default)).toEqual([false, true, false]);
    expect(filmCaptions(film, "de-DE").map((c) => [c.label, c.srclang, c.default])).toEqual([["Englisch", "en", true], ["Portugiesisch (Portugal)", "pt-PT", false], ["not a tag", "not a tag", false]]);
    expect(filmCaptions({ ...film, captions: [] }, "en-US")).toEqual([]);
  });
});
