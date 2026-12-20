/**
 * E16 Messages and E10 Announcements on the sample: Marta's thread with Leo copied to Carla (fixed for a minor), a
 * reply, a new conversation to a minor that always copies; the office's inbox; Marta's announcement to Teen B1 reaching
 * its students and the guardians of those under 18; what a teacher may not announce to; who may not write at all.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ALL_PRODUCERS } from "../../manifest/mail.ts";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import Messages, { announce, audiencesFor, guardiansOf, inboxOf, loadTalk, parseAudience, recipientsOf, reply, sentOf, startConversation, threadOf, titleOf, writableStudents } from "./Messages.tsx";
import { nowOf } from "./teach.ts";

const t = translator("en-US");
const TODAY = "2026-10-13";
const draw = async (persona: Persona, props: Record<string, unknown> = {}) => {
  const port = sampleStaff(persona);
  return renderToStaticMarkup(
    <I18nProvider>
      <Messages port={port} preload={await loadTalk(port)} {...props} />
    </I18nProvider>,
  );
};

describe("E16 Messages", () => {
  it("Marta's inbox: Leo's Room 4 thread only (the invoice one is the office's); the office sees both", async () => {
    const marta = sampleStaff("marta");
    const d = await loadTalk(marta);
    expect(inboxOf(d, marta.me()).map((c) => c["subject"])).toEqual(["Room 4 on Wednesday"]);
    const office = sampleStaff("rui");
    expect(inboxOf(await loadTalk(office), office.me()).map((c) => c["subject"]).sort()).toEqual(["Room 4 on Wednesday", "Your term 1 invoice"]);
    const leo = d.people.find((p) => p["name"] === "Leo Santos")!;
    expect(guardiansOf(d, leo["id"]).map((g) => g["name"])).toEqual(["Carla Santos"]);
    expect(threadOf(d, inboxOf(d, marta.me())[0]!["id"]).map((m) => m["body"])).toEqual(["Wednesday we meet in Room 4. Bring your reading log.", "OK, thank you!"]);
  });
  it("draws the fixed guardian copy for a minor", async () => {
    const out = await draw("marta");
    expect(out).toContain("Leo Santos");
    expect(out).toContain("Under 18");
    expect(out).toContain("Carla Santos (guardian) gets a copy.");
    expect(out).toContain("This can&#x27;t be removed for a student under 18.");
    expect(out).toContain("OK, thank you!");
    expect(out).toContain("never to each other");
  });
  it("Marta replies; an empty reply is refused", async () => {
    const port = sampleStaff("marta");
    const d = await loadTalk(port);
    const c = inboxOf(d, port.me())[0]!;
    await expect(reply(port, c, " ", t)).rejects.toThrow("Write the message");
    expect(await reply(port, c, "See you there.", t)).toMatchObject({ conversation_id: c["id"], from: "staff", staff_author: "marta" });
  });
  it("a new conversation with Maya (a minor) always copies the guardian; Daniel can write only to his classes' students", async () => {
    const port = sampleStaff("marta");
    const d = await loadTalk(port);
    const maya = d.people.find((p) => p["name"] === "Maya Costa")!;
    const teen = d.courses.find((c) => c["title"] === "Teen B1 — 2026/27")!;
    const c = await startConversation(port, d, maya["id"], teen["id"], "Reading log", "Please bring it on Wednesday.", t);
    expect(c).toMatchObject({ person_id: maya["id"], copies_guardian: true, course_id: teen["id"] });
    expect(threadOf(await loadTalk(port), c["id"])).toHaveLength(1);
    await expect(startConversation(port, d, maya["id"], teen["id"], "", "x", t)).rejects.toThrow("subject");
    const daniel = sampleStaff("daniel");
    const names = writableStudents(await loadTalk(daniel), daniel.me(), TODAY).map((o) => o.person["name"]);
    expect(names).toContain("Aylin Demir");
    expect(names).not.toContain("Maya Costa");
  });
  it("the assistant and finance don't write messages", async () => {
    expect(await draw("leonor")).toContain("Messages are answered by");
    expect(await draw("beatriz")).toContain("Messages are answered by");
    await expect(sampleStaff("leonor").create("conversation_messages", { body: "x" })).rejects.toThrow("may not");
  });
});

describe("E10 Announcements", () => {
  it("Marta announces to Teen B1 or its course; no year and no school for a teacher", async () => {
    const port = sampleStaff("marta");
    const d = await loadTalk(port);
    const keys = audiencesFor(d, port.me(), t);
    expect(keys.map((k) => k.label)).toEqual(["Teen B1 — 2026/27"]);
    const head = sampleStaff("head");
    const all = audiencesFor(await loadTalk(head), head.me(), t).map((k) => k.label);
    expect(all).toContain("Everyone at the school");
    expect(all).toContain("Teen B1 (the whole year)");
  });
  it("Teen B1 reaches its 12 students and the active guardians of those under 18", async () => {
    const d = await loadTalk(sampleStaff("marta"));
    const teen = d.classes.find((c) => c["name"] === "Teen B1")!;
    const r = recipientsOf(d, parseAudience(`class:${String(teen["id"])}`)!, TODAY);
    expect(r.students).toHaveLength(12);
    expect(r.guardians.map((g) => g["name"])).toEqual(["Carla Santos"]);
  });
  it("Marta sends one: the row names the class, its course and her; a school-wide one is refused her", async () => {
    const port = sampleStaff("marta");
    const d = await loadTalk(port);
    const key = audiencesFor(d, port.me(), t)[0]!.key;
    const teen = d.classes.find((c) => c["name"] === "Teen B1")!;
    const made = await announce(port, d, key, "Friday we finish at 17:30.\nBring the forms.", nowOf(port), t);
    expect(made).toMatchObject({ audience: "class", class_id: teen["id"], course_id: teen["course_id"], title: "Friday we finish at 17:30", sent_by: "marta" });
    await expect(announce(port, d, "everyone", "Hello", nowOf(port), t)).rejects.toThrow("Pick whom");
    await expect(announce(port, d, key, "  ", nowOf(port), t)).rejects.toThrow("Write the message");
    expect(sentOf(await loadTalk(port), port.me()).map((a) => a["title"])).toEqual(["Friday we finish at 17:30", "Room 4 on Wednesday"]);
  });
  it("a title is the first line, cut at a word", () => {
    expect(titleOf("Wednesday we meet in Room 4. Bring your reading log.")).toBe("Wednesday we meet in Room 4. Bring your reading log");
    expect(titleOf("x ".repeat(60)).endsWith("…")).toBe(true);
  });
  it("draws the comp's form and the sent line for Marta", async () => {
    const out = await draw("marta", { tab: "announcements" });
    expect(out).toContain("New announcement");
    expect(out).toContain("Guardians of students under 18 get a copy.");
    expect(out).toContain("Reaches 12 students and 1 guardian.");
    expect(out).toContain("Teen B1 — 2026/27");
    expect(out).toContain("Mon 12 Oct, 17:50");
  });
  it("the announcement's e-mail goes to each member of its class, course or year, and the guardians of a class or course a copy (`each`, LA19; LA40, LA44)", () => {
    const hops = ALL_PRODUCERS.filter((x) => x.kind === "announcement").map((x) => ("each" in x ? x.each.through.map((h) => h.table).join(">") : ""));
    expect(hops).toEqual(["class_members", "enrolments", "class_members>guardian_links", "enrolments>guardian_links", "classes>class_members"]);
  });
  it("students read the announcements sent to a course they hold or a class they are in, on their side (S7's notices); a guardian gets a copy by e-mail", async () => {
    const { buildManifest } = await import("../../manifest/build.ts");
    const entries = (buildManifest() as { publicAccess: { table: string; name?: string; methods: string[]; filters?: unknown[]; holds?: unknown; guardian?: unknown }[] }).publicAccess.filter((e) => e.table === "announcements");
    expect(entries.map((e) => [e.name, e.methods])).toEqual([["course_notices", ["GET"]], ["class_notices", ["GET"]]]);
    for (const e of entries) {
      expect(e.holds).toBeDefined();
      expect(e.guardian).toBeUndefined();
      expect(e.filters).toContainEqual({ column: "sent_at", op: "not-after-now" });
    }
  });
});
