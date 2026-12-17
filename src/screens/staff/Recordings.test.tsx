/**
 * Recordings on the staff side, on the sample: B1 Evenings' sessions 7 and 8 kept 90 days, session 9's recording added
 * once it ended, the refusals, and the panels' words.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import { addRecording, ClassRecordings, loadRecordings, RecordingAdd, recordingsOf, type RecData } from "./Recordings.tsx";

const t = translator("en-US");
const AFTER9 = "2026-10-13T20:00:00.000Z";
const b1 = (d: RecData) => d.classes.find((c) => String(c["name"]).startsWith("B1 Evenings"))!;
const session = (d: RecData, classId: unknown, n: number) => d.sessions.find((s) => s["class_id"] === classId && s["n"] === n)!;

describe("a class's recordings", () => {
  it("B1 Evenings: sessions 8 and 7, a file and a link, everyone present saw the notice, removed 90 days on", async () => {
    const port = sampleStaff("daniel");
    const d = await loadRecordings(port);
    const lines = recordingsOf(d, b1(d)["id"], port.today());
    expect(lines.map((l) => [l.session?.["n"], l.row["kind"], l.without])).toEqual([
      [8, "file", 0],
      [7, "link", 0],
    ]);
    expect(lines.every((l) => l.left > 0 && l.left <= 90)).toBe(true);
  });
});

describe("adding one", () => {
  it("session 9 once it ended: a link, kept the school's days; never twice, never before the end, never unrecorded", async () => {
    const port = sampleStaff("daniel");
    let d = await loadRecordings(port);
    const s9 = session(d, b1(d)["id"], 9);
    await expect(addRecording(port, d, s9["id"], "https://meet.example.com/recordings/tessera-b1-9", "2026-10-13T18:30:00.000Z", t)).rejects.toThrow("once the session has ended");
    await expect(addRecording(port, d, s9["id"], "http://meet.example.com/x", AFTER9, t)).rejects.toThrow("https link");
    const row = await addRecording(port, d, s9["id"], " https://meet.example.com/recordings/tessera-b1-9 ", AFTER9, t);
    expect(row).toMatchObject({ kind: "link", link: "https://meet.example.com/recordings/tessera-b1-9", remove_on: "2027-01-11" });
    d = await loadRecordings(port);
    await expect(addRecording(port, d, s9["id"], "https://meet.example.com/x", AFTER9, t)).rejects.toThrow("already has");
    const teen = d.classes.find((c) => String(c["name"]).startsWith("Teen B1"))!;
    const past = d.sessions.filter((s) => s["class_id"] === teen["id"] && String(s["ends_at"]) < AFTER9)[0]!;
    await expect(addRecording(port, d, past["id"], "https://meet.example.com/x", AFTER9, t)).rejects.toThrow("not marked recorded");
  });
  it("kept the school's days when it changes them", async () => {
    const port = sampleStaff("daniel");
    const d = await loadRecordings(port);
    d.settings!["recordings_keep_days"] = 30;
    expect(await addRecording(port, d, session(d, b1(d)["id"], 9)["id"], "https://meet.example.com/r/9", AFTER9, t)).toMatchObject({ remove_on: "2026-11-12" });
  });
});

describe("the panels' words", () => {
  const draw = async (node: (d: RecData, port: ReturnType<typeof sampleStaff>) => React.ReactNode) => {
    const port = sampleStaff("daniel");
    staff.set({ port, school: "Tessera Languages" });
    const d = await loadRecordings(port);
    return renderToStaticMarkup(<I18nProvider>{node(d, port)}</I18nProvider>);
  };
  it("E7's After: the comp's words", async () => {
    const out = await draw((d, port) => <RecordingAdd port={port} d={d} sessionId={session(d, b1(d)["id"], 9)["id"]} now={AFTER9} onAdded={() => undefined} />);
    for (const s of ["Session 9 has ended", "Add the recording", 'placeholder="Link from the meeting tool"', "Upload a file", ">Add<", "Shown only to this class, removed after", ">90<", "days."]) expect(out).toContain(s);
  });
  it("a session with its recording says so; the class's list", async () => {
    const added = await draw((d, port) => <RecordingAdd port={port} d={d} sessionId={session(d, b1(d)["id"], 8)["id"]} now={AFTER9} onAdded={() => undefined} />);
    expect(added).toContain("The recording is added. It is removed on");
    const list = await draw((d, port) => <ClassRecordings port={port} d={d} classId={b1(d)["id"]} onChanged={() => undefined} />);
    for (const s of ["Recordings · B1 Evenings", "Only this class sees them", "Session 8", "Uploaded file", "Link from the meeting tool", "Everyone present saw it", "days left", "Remove now"]) expect(list).toContain(s);
  });
});

describe("recordings wait", () => {
  it.todo("a recording file is uploaded from E7 once LA33 lands (a staff surface sends a file to Adminium's files route)");
  it.todo("each recording is removed on its day by Adminium's sweep once LA22 lands (a record class over a class's rows)");
  it.todo("the class watches a recording through the gated media route once LA3 lands");
  it.todo("the class is told \"Recording is up\" once LA19 lands (one-to-many mail)");
  it.todo("attendance by the session code stamps the recorded notice as the student joins (LA20)");
});
