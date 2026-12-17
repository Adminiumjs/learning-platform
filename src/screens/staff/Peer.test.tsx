/**
 * Peer review on the staff side, on the sample: Unit 3's opinion paragraph (B1 Evenings, Daniel): who reviewed whom,
 * late work joining the plan, missed reviews reassigned, E4's settings, E8's context line, and the panels' words.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import type { Row, StaffPort } from "../../staff/port.ts";
import { staff } from "../../staff/state.ts";
import { assignReviewers, feedbackReceived, loadPeer, PeerContext, PeerRoster, PeerSettings, peerOf, reassign, REASSIGN_HOURS, savePeerSettings, type PeerData } from "./Peer.tsx";

const t = translator("en-US");
const NOW = "2026-10-13T08:20:00.000Z";
const AFTER = "2026-10-15T08:00:00.000Z";
const unit3 = (d: PeerData) => d.assignments.find((a) => a["title"] === "Unit 3 opinion paragraph")!;
const personNamed = (d: PeerData, name: string) => d.people.find((p) => p["name"] === name)!;

describe("who reviewed whom", () => {
  it("the sample: Aylin reviewed Elif's (sent) and has Tiago's to write; every piece has its reviewers", async () => {
    const d = await loadPeer(sampleStaff("daniel"));
    const p = peerOf(d, unit3(d)["id"], NOW)!;
    expect(p.lines.map((l) => [l.author, l.reviewer, l.state])).toEqual([
      ["Elif Kaya", "Aylin Demir", "sent"],
      ["Tiago Almeida", "Aylin Demir", "waiting"],
    ]);
    expect(p.short).toBe(0);
    expect(peerOf(d, unit3(d)["id"], AFTER)!.lines.map((l) => l.state)).toEqual(["sent", "missed"]);
  });
  it("late work joins the plan; nobody reviews their own; missed reviews move to someone free with 48 hours", async () => {
    // Four more paragraphs handed in (students write their own; the teacher's port is given them to read).
    const base = sampleStaff("daniel");
    const extra: Row[] = [];
    const sent: Row[] = [];
    const port: StaffPort = { ...base, rows: async (ref) => [...(await base.rows(ref)), ...(ref === "submissions" ? extra : ref === "peer_reviews" ? sent : [])] };
    let d = await loadPeer(port);
    const a = unit3(d);
    for (const [i, name] of ["Mei Lin", "Kenji Sato", "Omar Benali", "Joana Pires"].entries())
      extra.push({ id: 9001 + i, assignment_id: a["id"], course_id: a["course_id"], person_id: personNamed(d, name)["id"], state: "handed_in", body: `${name}'s paragraph`, handed_in_at: NOW });
    d = await loadPeer(port);
    expect(peerOf(d, a["id"], NOW)!.short).toBe(6);
    const added = await assignReviewers(port, d, a["id"], NOW, t);
    d = await loadPeer(port);
    const p = peerOf(d, a["id"], NOW)!;
    expect(p.lines).toHaveLength(2 + added);
    expect(p.short).toBe(0);
    for (const w of p.work) expect(d.tasks.filter((x) => String(x["submission_id"]) === w.id).length).toBeGreaterThanOrEqual(2);
    for (const x of d.tasks.filter((x) => x["assignment_id"] === a["id"])) expect(String(d.submissions.find((s) => String(s["id"]) === String(x["submission_id"]))!["person_id"])).not.toBe(String(x["reviewer_id"]));
    expect(await assignReviewers(port, d, a["id"], NOW, t)).toBe(0);

    // The window closes: those who sent all theirs take the missed ones.
    const done = d.tasks.filter((x) => x["assignment_id"] === a["id"] && [personNamed(d, "Mei Lin"), personNamed(d, "Kenji Sato")].some((p) => String(p["id"]) === String(x["reviewer_id"])));
    expect(done.length).toBeGreaterThanOrEqual(2);
    for (const [i, x] of done.entries()) sent.push({ id: 8001 + i, peer_assignment_id: x["id"], course_id: a["course_id"], feedback: "Clear.", submitted_at: "2026-10-14T20:00:00.000Z" });
    d = await loadPeer(port);
    const closed = peerOf(d, a["id"], AFTER)!;
    expect(closed.movable.size).toBeGreaterThan(0);
    await expect(assignReviewers(port, d, a["id"], AFTER, t)).rejects.toThrow("window has ended");
    const moved = await reassign(port, d, a["id"], AFTER, t);
    expect(moved).toBe(closed.movable.size);
    d = await loadPeer(port);
    for (const [taskId, to] of closed.movable) {
      const row = d.tasks.find((x) => String(x["id"]) === taskId)!;
      expect(String(row["reviewer_id"])).toBe(to);
      expect(row["due_at"]).toBe(new Date(new Date(AFTER).getTime() + REASSIGN_HOURS * 3_600_000).toISOString());
      expect(String(d.submissions.find((s) => String(s["id"]) === String(row["submission_id"]))!["person_id"])).not.toBe(String(row["reviewer_id"]));
    }
    // A moved review has its own time: waiting, not missed.
    expect(peerOf(d, a["id"], AFTER)!.lines.filter((l) => closed.movable.has(String(l.task["id"]))).every((l) => l.state === "waiting")).toBe(true);
  });
});

describe("E4's peer settings", () => {
  it("1 to 5 each, a window after the hand-in date, a rubric of the course", async () => {
    const port = sampleStaff("daniel");
    const d = await loadPeer(port);
    const a = unit3(d);
    const v = { count: "3", endsAt: "2026-10-16T23:59", rubricId: String(a["rubric_id"]), lateAllowed: true };
    await expect(savePeerSettings(port, d, a, { ...v, count: "0" }, t)).rejects.toThrow("1 to 5");
    await expect(savePeerSettings(port, d, a, { ...v, endsAt: "2026-10-08T12:00" }, t)).rejects.toThrow("after the work is due");
    await expect(savePeerSettings(port, d, a, { ...v, endsAt: "" }, t)).rejects.toThrow("day and time");
    await expect(savePeerSettings(port, d, a, { ...v, rubricId: "nope" }, t)).rejects.toThrow("rubric");
    expect(await savePeerSettings(port, d, a, v, t)).toMatchObject({ peer_count: 3, peer_ends_at: "2026-10-16T22:59:00.000Z", late_allowed: true });
  });
});

describe("E8's context", () => {
  it("Elif's paragraph: one reviewer's words, never a mark", async () => {
    const d = await loadPeer(sampleStaff("daniel"));
    expect(feedbackReceived(d, personNamed(d, "Elif Kaya")["id"])).toEqual([{ title: "Unit 3 opinion paragraph", reviewers: 1, feedback: ["Your opinion is clear in the first line. Give one more example."] }]);
    expect(feedbackReceived(d, personNamed(d, "Tiago Almeida")["id"])).toEqual([]);
  });
});

describe("the panels' words", () => {
  const draw = async (node: (d: PeerData, port: ReturnType<typeof sampleStaff>) => React.ReactNode) => {
    const port = sampleStaff("daniel");
    staff.set({ port, school: "Tessera Languages" });
    const d = await loadPeer(port);
    return renderToStaticMarkup(<I18nProvider>{node(d, port)}</I18nProvider>);
  };
  it("E4: the settings", async () => {
    const out = await draw((d, port) => <PeerSettings port={port} d={d} assignment={unit3(d)} onSaved={() => undefined} />);
    for (const s of ["A peer review", "Feedback, never a mark", "Reviews each student writes", 'value="2"', "Window ends", 'value="2026-10-14T23:59"', "Unit 3 opinion paragraph · feedback", "File 1, File 2"]) expect(out).toContain(s);
  });
  it("who reviewed whom, and E8's line", async () => {
    const out = await draw((d, port) => <PeerRoster port={port} d={d} assignmentId={unit3(d)["id"]} now={NOW} onChanged={() => undefined} />);
    for (const s of ["Who reviewed whom · Unit 3 opinion paragraph", "Ends Wed 14 Oct, 23:59", "Work by", "Elif Kaya", "Aylin Demir", "Sent", "Waiting", "Every piece of work has its reviewers."]) expect(out).toContain(s);
    const ctx = await draw((d) => <PeerContext d={d} personId={personNamed(d, "Elif Kaya")["id"]} />);
    for (const s of ["Peer feedback received", "Context, not a mark", "1 reviewer"]) expect(ctx).toContain(s);
  });
});
