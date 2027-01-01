/**
 * E4 Lesson editor on the sample, as Daniel: the text saved and cleaned (D47), a film linked as its player's embed, a
 * film uploaded in its place, captions taken only as WebVTT, the lesson made an assignment, a quiz, plain again; locked
 * once work is in; the screen's words.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { FilmRefused, type StaffPort } from "../../staff/port.ts";
import { finishOf, lacksLength } from "../../lib/finish.ts";
import LessonEditor, { readMinutes, addVideoLink, loadLesson, readFilm, removeMedia, saveLesson, saveWork, setKind, uploadMedia } from "./LessonEditor.tsx";

const t = translator("en-US");
async function lesson(title: string, persona: "daniel" | "leonor" = "daniel") {
  const port = sampleStaff(persona);
  const id = (await port.rows("lessons")).find((l) => l["title"] === title)!["id"];
  return { port, id, d: await loadLesson(port, id) };
}

describe("E4's writes", () => {
  it("saves the text cleaned: raw HTML and a javascript link taken out", async () => {
    const { port, d } = await lesson("Making polite requests");
    const r = await saveLesson(port, d, " Making polite requests ", "## Softer requests\n\n<b>Bold</b> [x](javascript:alert(1)) [ok](https://tessera.example/u4)");
    expect(r.removed).toBe(3);
    expect(r.row["body"]).not.toContain("<b>");
    expect(r.row["body"]).not.toContain("javascript");
    expect(r.row["body"]).toContain("https://tessera.example/u4");
    await expect(saveLesson(port, d, " ", "")).rejects.toThrow("title");
  });
  it("one video: a link as the player's embed, then an upload in its place; captions only as WebVTT", async () => {
    const { port, id, d } = await lesson("Making polite requests");
    await expect(addVideoLink(port, d, "https://example.com/film.mp4", t)).rejects.toThrow("Only a YouTube or Vimeo film");
    await addVideoLink(port, d, "https://youtu.be/dQw4w9WgXcQ", t);
    let now = await loadLesson(port, id);
    expect(now.media.filter((m) => m["kind"] === "video" || m["kind"] === "video_link").map((m) => m["link"])).toEqual(["https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"]);
    await uploadMedia(port, now, new Blob(["film"]), "requests.mp4", "video", t);
    now = await loadLesson(port, id);
    expect(now.media.filter((m) => m["kind"] === "video" || m["kind"] === "video_link").map((m) => m["file"])).toEqual(["sample:requests.mp4"]);
    await expect(uploadMedia(port, now, new Blob(["1\n00:00:01,000 --> 00:00:02,000"]), "x.srt", "captions", t)).rejects.toThrow("WebVTT");
    const cap = await uploadMedia(port, now, new Blob(["WEBVTT\n\n00:00.000 --> 00:01.000\nHi"]), "captions-en.vtt", "captions", t, "en");
    expect(cap).toMatchObject({ kind: "captions", captions_language: "en", file: "sample:captions-en.vtt" });
    await removeMedia(port, now, cap);
    expect((await loadLesson(port, id)).media.some((m) => m["id"] === cap["id"])).toBe(false);
  });
  it("a film's length counts for its lesson: typed, taken from the film, empty again with another film; with no film the lesson is a text", async () => {
    const { port: sample, id, d } = await lesson("Making polite requests");
    const port: StaffPort = { ...sample, film: async () => "vid_abc", filmState: async () => ({ state: "ready", seconds: 62 }) };
    await addVideoLink(port, d, "https://youtu.be/dQw4w9WgXcQ", t);
    let now = await loadLesson(port, id);
    // Another site's film tells no length, and the one before it says nothing about it.
    expect([now.lesson["minutes"], finishOf(now.lesson), lacksLength(now.lesson)]).toEqual([null, "watch", true]);
    await saveLesson(port, now, "Making polite requests", "", readMinutes(" 14 ", t));
    now = await loadLesson(port, id);
    expect([now.lesson["minutes"], lacksLength(now.lesson)]).toEqual([14, false]);
    for (const wrong of ["-1", "1.5", "ten", "1441"]) expect(() => readMinutes(wrong, t), wrong).toThrow(t("e4.minutesWrong"));
    expect([readMinutes("", t), readMinutes("0", t)]).toEqual([null, 0]);
    const film = await uploadMedia(port, now, new Blob(["film"]), "new.mp4", "video", t);
    now = await loadLesson(port, id);
    expect(now.lesson["minutes"]).toBeNull();
    await readFilm(port, film, now.lesson);
    now = await loadLesson(port, id);
    expect(now.lesson["minutes"]).toBe(1);
    await removeMedia(port, now, now.media.find((m) => m["id"] === film["id"])!);
    now = await loadLesson(port, id);
    expect([now.lesson["kind"], finishOf(now.lesson)]).toEqual(["text", "tick"]);
  });
  it("a film goes to the video service for a row made first, and replaces the old one only once it is in", async () => {
    const { port: sample, id, d } = await lesson("Making polite requests");
    await uploadMedia(sample, d, new Blob(["old"]), "old.mp4", "video", t);
    const films = async (port: StaffPort) => (await loadLesson(port, id)).media.filter((m) => m["kind"] === "video" || m["kind"] === "video_link").map((m) => m["file"]);
    const asked: unknown[] = [];
    const port: StaffPort = {
      ...sample,
      film: async (_file, target) => {
        asked.push(target.title, (await sample.rows("lesson_media")).some((m) => m["id"] === target.recordId));
        return "vid_abc";
      },
      upload: async () => Promise.reject(new Error("never kept as a file")),
    };
    for (const [why, said] of [["hours", "e4.film.hours"], ["failed", "e4.film.notSent"]] as const) {
      const refused: StaffPort = { ...port, film: async () => Promise.reject(new FilmRefused(why)) };
      await expect(uploadMedia(refused, await loadLesson(port, id), new Blob(["film"]), "new.mp4", "video", t)).rejects.toThrow(t(said));
      expect(await films(port)).toEqual(["sample:old.mp4"]);
    }
    await uploadMedia(port, await loadLesson(port, id), new Blob(["film"]), "new.mp4", "video", t);
    expect(asked).toEqual(["Making polite requests", true]);
    expect(await films(port)).toEqual(["vid_abc"]);
    expect((await loadLesson(port, id)).lesson["kind"]).toBe("video");
  });
  it("a film's length is kept on its row once the service tells it; a file is never asked about", async () => {
    const { port: sample, id, d } = await lesson("Making polite requests");
    let asks = 0;
    let ready = false;
    const port: StaffPort = { ...sample, film: async () => "vid_abc", filmState: async () => (asks++, ready ? { state: "ready", seconds: 62 } : { state: "processing", seconds: null }) };
    const row = await uploadMedia(port, d, new Blob(["film"]), "new.mp4", "video", t);
    const kept = async () => (await loadLesson(port, id)).media.find((m) => m["id"] === row["id"])!["seconds"] ?? null;
    expect((await readFilm(port, row))?.state).toBe("processing");
    expect(await kept()).toBeNull();
    ready = true;
    await readFilm(port, row);
    expect(await kept()).toBe(62);
    expect(await readFilm(port, { id: 1, file: "fil_abc" })).toBeNull();
    expect(asks).toBe(2);
  });
  it("an assignment with its brief, then a quiz, then plain again; the lesson's kind follows", async () => {
    const { port, id, d } = await lesson("Agendas").catch(async () => lesson("Lesson 12"));
    const a = await setKind(port, d, "work", t);
    expect(a).toMatchObject({ kind: "work", lesson_id: id, attempts: 1 });
    let now = await loadLesson(port, id);
    expect(now.lesson["kind"]).toBe("assignment");
    await saveWork(port, now.assignment!, { instructions: "Write an agenda <i>now</i>.", due: "2026-10-20T23:59", points: "20", late: true }, "Europe/Lisbon", t);
    now = await loadLesson(port, id);
    expect(now.assignment).toMatchObject({ instructions: "Write an agenda now.", due_at: "2026-10-20T22:59:00.000Z", points: 20, late_allowed: true });
    await setKind(port, now, "quiz", t);
    now = await loadLesson(port, id);
    expect([now.assignment?.["kind"], now.lesson["kind"]]).toEqual(["quiz", "quiz"]);
    await setKind(port, now, "plain", t);
    now = await loadLesson(port, id);
    expect([now.assignment, now.lesson["kind"]]).toEqual([null, "text"]);
  });
  it("can't change once work is handed in", async () => {
    const { port, d } = await lesson("Complaints");
    const fake = { ...d, assignment: { id: 999, kind: "work", locked: false }, submissions: [{ assignment_id: 999, state: "handed_in" }] };
    await expect(setKind(port, fake, "quiz", t)).rejects.toThrow("can't change");
  });
  it("an assistant reads a lesson and changes nothing", async () => {
    const { port, d } = await lesson("Complaints", "leonor");
    await expect(saveLesson(port, d, "Mine", "")).rejects.toThrow();
    await expect(setKind(port, d, "work", t)).rejects.toThrow();
  });
});

describe("E4's screen", () => {
  it("draws the comp's parts", async () => {
    const { port, d } = await lesson("Making polite requests");
    const out = renderToStaticMarkup(
      <I18nProvider>
        <LessonEditor port={port} preload={d} lessonId={String(d.lesson["id"])} />
      </I18nProvider>,
    );
    for (const w of ["Lesson editor", "Unit 4 · lesson 2", "Save", "Lesson title", "Video", "Upload a video", "Link from YouTube (no-cookie)", "Link from Vimeo", "Players the owner switched on in Studio. Other links are refused.", "Text · Markdown", "Preview", "No raw HTML. Links https and mailto only.", "Add files", "Captions (VTT)", "This lesson is", "Plain", "An assignment", "A peer review", "Window, rubric, reviewers per paragraph", "A quiz", "Opens the quiz settings"]) expect(out, w).toContain(w);
  });
});
