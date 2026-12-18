/**
 * Recordings on the staff side, on the sample: B1 Evenings' sessions 7 and 8 kept 90 days, session 9's recording added
 * once it ended, the refusals, and the panels' words.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ALL_PRODUCERS } from "../../manifest/mail.ts";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import { addRecording, ClassRecordings, loadRecordings, RecordingAdd, recordingsOf, uploadRecording, type RecData } from "./Recordings.tsx";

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
    // Teen B1 is Marta's: the sample cuts a teacher's rows to their own, as Adminium does (T15a).
    const marta = sampleStaff("marta");
    const m = await loadRecordings(marta);
    const teen = m.classes.find((c) => String(c["name"]).startsWith("Teen B1"))!;
    const past = m.sessions.filter((s) => s["class_id"] === teen["id"] && String(s["ends_at"]) < AFTER9)[0]!;
    await expect(addRecording(marta, m, past["id"], "https://meet.example.com/x", AFTER9, t)).rejects.toThrow("not marked recorded");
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
  it("a recording file is uploaded from E7 through the staff session (LA33), then its row names the file", async () => {
    const port = sampleStaff("daniel");
    const d = await loadRecordings(port);
    const s9 = session(d, b1(d)["id"], 9);
    await expect(uploadRecording(port, d, s9["id"], new Blob([new Uint8Array([1])]), "session.mp4", "2026-10-13T18:30:00.000Z", t)).rejects.toThrow("once the session has ended");
    const row = await uploadRecording(port, d, s9["id"], new Blob([new Uint8Array([1])]), "session.mp4", AFTER9, t);
    expect(row).toMatchObject({ kind: "file", file: "sample:session.mp4", session_id: s9["id"], remove_on: "2027-01-11" });
  });
  it("each recording is removed by Adminium's sweep the day after its day: a record class of no person (LA22)", async () => {
    const { RECORD_CLASSES } = await import("../../manifest/record-classes.ts");
    const recordings = RECORD_CLASSES.find((c) => c.key === "recordings")!;
    expect(recordings).toMatchObject({ tables: ["recordings"], keep: { n: 1, unit: "days", from: ["remove_on"] }, then: "delete" });
    expect("person" in recordings).toBe(false);
  });
  it("the class watches a recording through the gated media route (LA3): held through its session, played by a signed link", async () => {
    const { buildManifest } = await import("../../manifest/build.ts");
    const entry = (buildManifest() as { publicAccess: Record<string, unknown>[] }).publicAccess.find((e) => e["table"] === "recordings")!;
    expect(entry).toMatchObject({ methods: ["GET"], level: "verified", holds: { via: { column: "session_id", table: "sessions" } }, media: ["file"] });
  });
  it("the class is told \"Recording is up\" (the outbox's recording_up, each member of the class: T17; ships with LA44)", () => {
    const p = ALL_PRODUCERS.find((x) => x.kind === "recording_up");
    expect(p && "each" in p ? [p.each.from, p.each.through[0]?.table] : null).toEqual(["class_id", "class_members"]);
  });
  it("attendance by the session code stamps the recorded notice as the student joins (LA20)", async () => {
    const { buildManifest } = await import("../../manifest/build.ts");
    const m = buildManifest() as { publicAccess: Record<string, unknown>[]; requiredSchema: { tables: { ref: string; columns: { ref: string; rules?: Record<string, unknown> }[] }[] } };
    const code = m.publicAccess.find((e) => e["table"] === "attendance" && e["sessionCode"] !== undefined)!;
    expect(code).toMatchObject({ methods: ["POST"], defaults: { by: "code", mark: "present" }, sessionCode: { table: "sessions", column: "code", opened: "code_opened_at" } });
    const notice = m.requiredSchema.tables.find((x) => x.ref === "attendance")!.columns.find((c) => c.ref === "recorded_notice_at")!;
    expect(notice.rules).toEqual({ stamp: { set: "now", on: { column: "by", values: ["code"] } } });
  });
});
