import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SAMPLE_MOMENT } from "../../../data/sample.ts";
import { sampleRows, sampleSource } from "../../../data/sampleSource.ts";
import type { LearnerPort } from "../../../data/port.ts";
import { schoolOf } from "../../../data/schoolRow.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import Discussion, { ReportSheet } from "./Discussion.tsx";
import Lesson, { clock, Embed } from "./Lesson.tsx";
import Messages from "./Messages.tsx";
import Rooms from "./Rooms.tsx";

const rows = sampleRows();
const school = schoolOf(rows["settings"]![0]!);
const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const now = new Date(SAMPLE_MOMENT).toISOString();
const evId = String(rows["courses"]!.find((c) => c["title"] === "B1 Evenings — Term 1")!["id"]);
const lessonOf = (title: string) => String(rows["lessons"]!.find((l) => l["title"] === title && String(l["course_id"]) === evId)!["id"]);
const aylin = () => sampleSource({ as: "aylin.demir@example.com" });
const lessonProps = { school, notes: [], questions: [], sending: null, onTab: nop, onOpen: nop, onPosition: nop, onTime: nop, onMarkDone: nop, onAddNote: nop, onEditNote: nop, onDeleteNote: nop, onAsk: nop, onReply: nop, onReport: nop };

describe("the clock a video shows", () => {
  it("reads minutes and seconds, and hours past one", () => {
    expect([clock(0), clock(130), clock(402), clock(845), clock(3725)]).toEqual(["0:00", "2:10", "6:42", "14:05", "1:02:05"]);
  });
});

describe("a film on YouTube or Vimeo", () => {
  it("plays in that player's own frame, with a private film's hash kept", () => {
    const frame = html(<Embed src="https://player.vimeo.com/video/76979871?h=abcdef12" title="Requests" onFailed={nop} />);
    expect(frame).toContain('src="https://player.vimeo.com/video/76979871?h=abcdef12&amp;autoplay=1"');
    expect(frame).toContain('title="Requests"');
    expect(frame.toLowerCase()).toContain('referrerpolicy="strict-origin-when-cross-origin"');
    expect(frame).toContain('sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"');
  });
  it("loads nothing of theirs before play is pressed", async () => {
    const l = await aylin().lesson(lessonOf("Making polite requests"));
    const page = html(<Lesson {...lessonProps} lesson={{ ...l, video: { ...l.video!, url: null, embed: "https://www.youtube-nocookie.com/embed/abcdefghijk" } }} tab="overview" />);
    expect(page).not.toContain("<iframe");
    expect(page).not.toContain("youtube");
    expect(page).toContain('class="play"');
  });
});

describe("S8: Aylin's lesson", () => {
  it("resumes Making polite requests at 6:42 of 14:05, in Unit 4's outline", async () => {
    const l = await aylin().lesson(lessonOf("Making polite requests"));
    expect([l.title, l.position, l.video?.seconds, l.video?.captions, l.done]).toEqual(["Making polite requests", 402, 845, "en", false]);
    expect(l.steps.map((s) => `${s.title}:${s.state}`)).toEqual(["Polite requests:done", "Making polite requests:now", "Complaints:open"]);
    expect(l.nextLocked).toEqual({ module: "Unit 5 · Meetings", opensAt: "2026-10-15T18:00:00.000Z" });
    expect(l.needs).toBeNull();
    expect(l.opensAt).toBeNull();
  });
  it("keeps her notes by the moment, and the visit's edits", async () => {
    const port = aylin();
    const id = lessonOf("Making polite requests");
    expect((await port.notes(id)).map((n) => [n.atSecond, n.body])).toEqual([
      [130, "Could you… vs Would you mind…"],
      [355, '"I was wondering if" sounds softer'],
    ]);
    await port.addNote(id, 402, "Soft openers");
    const added = (await port.notes(id)).at(-1)!;
    await port.editNote(added.id, "Soft openers first");
    expect((await port.notes(id)).at(-1)?.body).toBe("Soft openers first");
    await port.deleteNote(added.id);
    expect(await port.notes(id)).toHaveLength(2);
  });
  it("saves the place and the tick, for this visit", async () => {
    const port = aylin();
    const id = lessonOf("Making polite requests");
    await port.savePosition(id, 500.4);
    await port.markDone(id, true);
    expect(await port.lesson(id)).toMatchObject({ position: 500, done: true });
  });
  it("a film is finished by watching it, by its place or by its time; a check by passing it; neither by a click", async () => {
    const id = lessonOf("Making polite requests");
    const row = rows["lessons"]!.find((l) => String(l["id"]) === id)!;
    const was = { kind: row["kind"], minutes: row["minutes"], needs_check: row["needs_check"] };
    const page = async (port: LearnerPort) => html(<Lesson {...lessonProps} lesson={await port.lesson(id)} tab="overview" />);
    try {
      Object.assign(row, { kind: "video", minutes: 14 });
      const port = aylin();
      await port.markDone(id, true);
      expect(await port.lesson(id)).toMatchObject({ done: false, finish: "watch", lacksLength: false });
      expect(await page(port)).toContain("Done once you have watched most of the video");
      expect(await page(port)).not.toContain("Mark done");
      // She had watched 402 seconds: seven tenths of fourteen minutes are 588.
      expect(await port.addTime(id, 180)).toBe(false);
      expect(await port.addTime(id, 6)).toBe(true);
      // Watched is watched: nothing to take back.
      expect(await port.lesson(id)).toMatchObject({ done: true, ticked: false });
      expect(await page(port)).not.toContain("Not done");
      expect(await aylin().savePosition(id, 600)).toBe(true);
      Object.assign(row, { minutes: null });
      expect(await page(aylin())).toContain("the school has to enter its length first");
      Object.assign(row, { needs_check: true });
      expect(await page(aylin())).toContain("Done once you pass its quiz");
    } finally {
      Object.assign(row, was);
    }
  });
  it("Complaints asks for Making polite requests first; done, it opens", async () => {
    const port = aylin();
    expect((await port.lesson(lessonOf("Complaints"))).needs?.title).toBe("Making polite requests");
    await port.markDone(lessonOf("Making polite requests"), true);
    expect((await port.lesson(lessonOf("Complaints"))).needs).toBeNull();
  });
  it("Unit 5 is locked until Thu 15 Oct, 19:00", async () => {
    expect((await aylin().lesson(lessonOf("Lesson 12"))).opensAt).toBe("2026-10-15T18:00:00.000Z");
  });
  it("a lesson of a course she doesn't hold is refused", async () => {
    const other = String(rows["lessons"]!.find((l) => l["course_id"] === rows["courses"]!.find((c) => c["title"] === "German A1")?.["id"])?.["id"]);
    await expect(aylin().lesson(other)).rejects.toThrow();
  });
  it("renders the player, the notes and Mark done; locked and prerequisite say why", async () => {
    const port = aylin();
    const l = await port.lesson(lessonOf("Making polite requests"));
    const out = html(<Lesson {...lessonProps} lesson={l} tab="notes" notes={await port.notes(l.id)} />);
    for (const s of ["Play, resume at 6:42", "6:42 / 14:05", "Resume at 6:42 · saved by the school, on any device", "Note at 6:42", "Could you… vs Would you mind…", "Mark done", "Counts for your progress", 'aria-selected="true"', "Thu 15 Oct"]) expect(out, s).toContain(s);
    const locked = html(<Lesson {...lessonProps} lesson={await port.lesson(lessonOf("Lesson 12"))} tab="notes" />);
    expect(locked).toContain("Thu 15 Oct, 19:00");
    expect(locked).not.toContain("Mark done");
    const pre = html(<Lesson {...lessonProps} lesson={await port.lesson(lessonOf("Complaints"))} tab="notes" />);
    expect(pre).toContain("Finish &quot;Making polite requests&quot; first.");
    expect(html(<Lesson {...lessonProps} lesson={l} tab="notes" failed />)).toContain("Can&#x27;t load this video");
  });
});

describe("S9: B1 Evenings' questions", () => {
  it("lists the lesson questions oldest first, with Leonor's answer; Omar's hidden post only to Omar", async () => {
    const posts = await aylin().posts(evId, "lesson");
    expect(posts.map((p) => p.by)).toEqual(["Aylin Demir", "Mei Lin", "Kenji Sato", "Tiago Almeida"]);
    expect(posts[0]).toMatchObject({ mine: true, lesson: "Unit 4 · Making polite requests", answer: { by: "Leonor Dias", role: "assistant" } });
    expect(await aylin().posts(evId, "class")).toEqual([]);
    const omar = await sampleSource({ as: "omar.benali@example.com" }).posts(evId, "class");
    expect(omar.map((p) => p.hidden)).toEqual([{ reason: "Off-topic" }]);
  });
  it("asks and replies in this visit", async () => {
    const port = aylin();
    await port.ask(evId, null, "Who brings snacks?");
    const [p] = await port.posts(evId, "class");
    await port.reply(p!.id, "Me!");
    expect((await port.posts(evId, "class"))[0]).toMatchObject({ body: "Who brings snacks?", mine: true, answer: { body: "Me!" } });
  });
  it("renders the filters, the cards and the hidden note; the report sheet's four reasons", async () => {
    const posts = await aylin().posts(evId, "lesson");
    const out = html(<Discussion school={school} courses={[{ id: evId, title: "B1 Evenings" }]} courseId={evId} tab="lesson" filter="unanswered" posts={posts} lessons={[]} sending={null} onCourse={nop} onTab={nop} onFilter={nop} onAsk={nop} onReply={nop} onReport={nop} />);
    expect(out).toContain('aria-pressed="true"');
    expect(out).not.toContain("Leonor Dias");
    expect(out.match(/chip t-warn">Unanswered/g)?.length).toBe(3);
    const omar = await sampleSource({ as: "omar.benali@example.com" }).posts(evId, "class");
    expect(html(<Discussion school={school} courses={[]} courseId={evId} tab="class" filter="all" posts={omar} lessons={[]} sending={null} onCourse={nop} onTab={nop} onFilter={nop} onAsk={nop} onReply={nop} onReport={nop} />)).toContain("Hidden by the class&#x27;s teachers: off-topic.");
    const sheet = html(<ReportSheet sending={false} onSend={nop} onCancel={nop} />);
    for (const s of ["Off-topic", "Unkind or rude", "Shares someone&#x27;s private details", "Something else", "The author is never told who reported it."]) expect(sheet, s).toContain(s);
  });
});

describe("S10: Room A", () => {
  it("is Aylin's, with seven members, its meeting and three posts; she posts", async () => {
    const port = aylin();
    const [r] = await port.rooms();
    expect([r!.name, r!.members, r!.meetingLink, r!.posts.map((p) => p.by)]).toEqual(["B1 Evenings — Room A", 7, "https://meet.example.com/tessera-b1-room-a", ["Mei Lin", "Kenji Sato", "Aylin Demir"]]);
    await port.postToRoom(r!.id, "See you there");
    expect((await port.rooms())[0]!.posts.at(-1)).toMatchObject({ body: "See you there", mine: true });
    expect(await sampleSource({ as: "leo.santos@example.com" }).rooms()).toEqual([]);
  });
  it("renders the teachers-read note and Report on others' posts only", async () => {
    const out = html(<Rooms school={school} rooms={await aylin().rooms()} sending={null} onPost={nop} onReport={nop} />);
    expect(out).toContain("Your teachers can read this room.");
    expect(out).toContain("meet.example.com/tessera-b1-room-a");
    expect(out.match(/aria-label="Report /g)?.length).toBe(2);
  });
});

describe("S19: Leo's messages", () => {
  it("holds Marta's thread, his guardian copied, and the office's, newest first", async () => {
    const list = await sampleSource({ as: "leo.santos@example.com" }).conversations();
    expect(list.map((c) => [c.with, c.copiesGuardian, c.open])).toEqual([
      ["Marta Ferreira", true, true],
      [null, true, false],
    ]);
    expect(list[0]!.messages.map((m) => [m.mine, m.body])).toEqual([
      [false, "Wednesday we meet in Room 4. Bring your reading log."],
      [true, "OK, thank you!"],
    ]);
  });
  it("replies and starts a conversation in this visit", async () => {
    const port = sampleSource({ as: "leo.santos@example.com" });
    const [marta] = await port.conversations();
    await port.sendMessage(marta!.id, "See you Wednesday");
    const id = await port.startConversation("Bus pass", null, "Where do I get one?");
    const list = await port.conversations();
    expect(list.find((c) => c.id === marta!.id)!.messages.at(-1)?.body).toBe("See you Wednesday");
    expect(list.find((c) => c.id === id)).toMatchObject({ subject: "Bus pass", with: null, copiesGuardian: true });
  });
  it("renders the copy line with the guardian's name, the bubbles and Reply to Marta", async () => {
    const list = await sampleSource({ as: "leo.santos@example.com" }).conversations();
    const out = html(<Messages school={school} conversations={list} selected={list[0]!.id} now={now} guardian="Carla Santos" sending={null} writing={false} onSelect={nop} onWrite={nop} onSend={nop} onStart={nop} />);
    for (const s of ["Your guardian Carla Santos gets a copy of messages from staff.", "Reply to Marta", "The office", "Messages between students aren&#x27;t part of Tessera Languages."]) expect(out, s).toContain(s);
  });
});
