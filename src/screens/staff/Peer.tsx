/**
 * Peer review on the staff side (plan 92 §4.6, Q13 A, D7): the panels T15's screens mount.
 *
 *   - `PeerSettings`: E4's "A peer review" lesson kind (P3 E4, "Window, rubric, reviewers per paragraph"): how many
 *     reviews each student writes, when the window ends, the rubric, late hand-ins.
 *   - `PeerRoster`: who reviewed whom for one peer review, with "Assign reviewers" (the first plan, and late work
 *     joining it) and "Reassign missed" once a review's time is up. Staff see names; peers never do.
 *   - `PeerContext`: E8's "Peer feedback she received · Context, not a mark" line.
 *
 * Peers give feedback, never a grade (D7). The rule is `lib/peer.ts`. Map: `workplan/92-t18/3-peer.md`.
 */
import { useId, useState } from "react";

import { useI18n, type T } from "../../i18n/index.tsx";
import { planReviews, reassignMissed, taskState, topUp, windowState, type PeerPair, type PeerTask, type PeerWork, type TaskState } from "../../lib/peer.ts";
import { fmtDay, fmtTime, instantOfWall, wallIn } from "../../staff/format.ts";
import { Btn, Card, Chip, Field, Note, Table } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";

export interface PeerData {
  assignments: Row[];
  submissions: Row[];
  tasks: Row[];
  reviews: Row[];
  people: Row[];
  rubrics: Row[];
}
const REFS = ["assignments", "submissions", "peer_assignments", "peer_reviews", "people", "rubrics"] as const;
export async function loadPeer(port: StaffPort): Promise<PeerData> {
  const [assignments, submissions, tasks, reviews, people, rubrics] = (await Promise.all(REFS.map((r) => port.rows(r)))) as Row[][];
  return { assignments: assignments!, submissions: submissions!, tasks: tasks!, reviews: reviews!, people: people!, rubrics: rubrics! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const same = (a: unknown, b: unknown) => str(a) === str(b);
const nameOf = (d: PeerData, id: unknown) => str(d.people.find((p) => same(p["id"], id))?.["name"]);

/** How long a reassigned review has, from the moment it is moved. */
export const REASSIGN_HOURS = 48;

export interface RosterLine {
  task: Row;
  author: string;
  reviewer: string;
  state: TaskState;
  /** When this review is due: its own (a moved one), else the window's end. */
  due: string | null;
  feedback: string | null;
}

export interface PeerOf {
  assignment: Row;
  work: PeerWork[];
  lines: RosterLine[];
  /** Hand-ins with fewer reviewers than asked. */
  short: number;
  /** Reviews whose time is up, unsent, that someone free could take. */
  movable: Map<string, string>;
}

/** One peer review's state at `now`: the work handed in, each review and its state, what the buttons would do. */
export function peerOf(d: PeerData, assignmentId: unknown, now: string): PeerOf | null {
  const assignment = d.assignments.find((a) => same(a["id"], assignmentId) && a["kind"] === "peer");
  if (assignment === undefined) return null;
  const work: PeerWork[] = d.submissions.filter((s) => same(s["assignment_id"], assignment["id"]) && s["state"] !== "draft").map((s) => ({ id: str(s["id"]), personId: str(s["person_id"]) }));
  const rows = d.tasks.filter((x) => same(x["assignment_id"], assignment["id"]));
  const sentOf = (task: Row) => d.reviews.find((r) => same(r["peer_assignment_id"], task["id"]) && r["submitted_at"] !== null && r["submitted_at"] !== undefined) ?? null;
  const lines = rows
    .map((task) => {
      const sub = d.submissions.find((s) => same(s["id"], task["submission_id"]));
      const due = str(task["due_at"]) || str(assignment["peer_ends_at"]) || null;
      const sent = sentOf(task);
      return { task, author: nameOf(d, sub?.["person_id"]), reviewer: nameOf(d, task["reviewer_id"]), state: taskState({ sent: sent !== null }, windowState(due, now)), due, feedback: sent === null ? null : str(sent["feedback"]) };
    })
    .sort((a, b) => a.author.localeCompare(b.author) || a.reviewer.localeCompare(b.reviewer));
  const pairs: PeerPair[] = rows.map((x) => ({ submissionId: str(x["submission_id"]), reviewerId: str(x["reviewer_id"]) }));
  const want = num(assignment["peer_count"]) ?? 0;
  const short = work.filter((w) => pairs.filter((p) => p.submissionId === w.id).length < Math.min(want, new Set(work.map((x) => x.personId)).size - 1)).length;
  // Only a review whose time is up moves; one with a review row begun stays with its writer.
  const tasks: PeerTask[] = rows.map((x) => {
    const line = lines.find((l) => l.task === x)!;
    const begun = d.reviews.some((r) => same(r["peer_assignment_id"], x["id"]));
    return { id: str(x["id"]), submissionId: str(x["submission_id"]), reviewerId: str(x["reviewer_id"]), sent: line.state !== "missed" || begun };
  });
  return { assignment, work, lines, short, movable: reassignMissed(tasks, work) };
}

/** The first plan, or late work joining it: new `peer_assignments` rows only, due when the window ends. */
export async function assignReviewers(port: StaffPort, d: PeerData, assignmentId: unknown, now: string, t: T): Promise<number> {
  const p = peerOf(d, assignmentId, now);
  if (p === null) throw new Error(t("peer.s.notPeer"));
  const count = num(p.assignment["peer_count"]);
  if (count === null || count < 1) throw new Error(t("peer.s.noCount"));
  if (windowState(str(p.assignment["peer_ends_at"]) || null, now) === "closed") throw new Error(t("peer.s.closed"));
  const existing: PeerPair[] = d.tasks.filter((x) => same(x["assignment_id"], p.assignment["id"])).map((x) => ({ submissionId: str(x["submission_id"]), reviewerId: str(x["reviewer_id"]) }));
  const pairs = existing.length === 0 ? planReviews(p.work, count) : topUp(p.work, existing, count);
  // The rows' own ids back, not their text.
  const idOf = (rows: Row[], v: string) => rows.find((x) => same(x["id"], v))?.["id"] ?? v;
  for (const pair of pairs)
    await port.create("peer_assignments", { assignment_id: p.assignment["id"], course_id: p.assignment["course_id"], submission_id: idOf(d.submissions, pair.submissionId), reviewer_id: idOf(d.people, pair.reviewerId), due_at: p.assignment["peer_ends_at"] ?? null });
  return pairs.length;
}

/** Missed reviews moved to someone who sent all theirs, each given `REASSIGN_HOURS` from now. */
export async function reassign(port: StaffPort, d: PeerData, assignmentId: unknown, now: string, t: T): Promise<number> {
  const p = peerOf(d, assignmentId, now);
  if (p === null) throw new Error(t("peer.s.notPeer"));
  const due = new Date(new Date(now).getTime() + REASSIGN_HOURS * 3_600_000).toISOString();
  for (const [taskId, reviewerId] of p.movable) {
    const task = d.tasks.find((x) => same(x["id"], taskId))!;
    const reviewer = d.people.find((x) => same(x["id"], reviewerId));
    await port.update("peer_assignments", task["id"], { reviewer_id: reviewer?.["id"] ?? reviewerId, due_at: due });
  }
  return p.movable.size;
}

export interface PeerSettingsInput {
  count: string;
  /** The window's end on the school's wall clock (`YYYY-MM-DDTHH:mm`). */
  endsAt: string;
  rubricId: string | null;
  lateAllowed: boolean;
}

/** Save E4's peer settings: 1 to 5 reviews each, a window that ends after the hand-in date, a rubric of the course. */
export async function savePeerSettings(port: StaffPort, d: PeerData, assignment: Row, v: PeerSettingsInput, t: T): Promise<Row> {
  const count = Number(v.count);
  if (!Number.isInteger(count) || count < 1 || count > 5) throw new Error(t("peer.s.badCount"));
  const ends = instantOfWall(v.endsAt, port.zone());
  if (ends === null) throw new Error(t("peer.s.badEnd"));
  const due = str(assignment["due_at"]);
  if (due !== "" && new Date(ends).getTime() <= new Date(due).getTime()) throw new Error(t("peer.s.endBeforeDue"));
  if (v.rubricId !== null && !d.rubrics.some((r) => same(r["id"], v.rubricId) && same(r["course_id"], assignment["course_id"]))) throw new Error(t("peer.s.badRubric"));
  return port.update("assignments", assignment["id"], { peer_count: count, peer_ends_at: ends, rubric_id: v.rubricId, late_allowed: v.lateAllowed });
}

const STATE_CHIP: Record<TaskState, { key: "peer.s.sent" | "peer.s.waiting" | "peer.s.missed"; tone: "t-pos" | "t-n" | "t-warn" }> = {
  sent: { key: "peer.s.sent", tone: "t-pos" },
  waiting: { key: "peer.s.waiting", tone: "t-n" },
  missed: { key: "peer.s.missed", tone: "t-warn" },
};

/** E4's "A peer review" settings. */
export function PeerSettings({ port, d, assignment, onSaved }: { port: StaffPort; d: PeerData; assignment: Row; onSaved: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const zone = port.zone();
  const [v, setV] = useState<PeerSettingsInput>({
    count: str(num(assignment["peer_count"]) ?? 2),
    endsAt: assignment["peer_ends_at"] ? wallIn(str(assignment["peer_ends_at"]), zone) : "",
    rubricId: assignment["rubric_id"] === null || assignment["rubric_id"] === undefined ? null : str(assignment["rubric_id"]),
    lateAllowed: assignment["late_allowed"] === true,
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const can = port.me().can("assignments", "update");
  const rubrics = d.rubrics.filter((r) => same(r["course_id"], assignment["course_id"]));
  return (
    <Card title={t("peer.s.title")} right={<Chip tone="t-acc">{t("peer.s.notMark")}</Chip>}>
      <p className="tiny">{t("peer.s.help")}</p>
      <div className="row wrap" style={{ alignItems: "flex-end" }}>
        <div style={{ width: 160 }}>
          <Field id={`${id}-n`} label={t("peer.s.count")}>
            <input id={`${id}-n`} className="in m" inputMode="numeric" value={v.count} disabled={!can} onChange={(e) => setV({ ...v, count: e.target.value })} />
          </Field>
        </div>
        <div className="grow">
          <Field id={`${id}-e`} label={t("peer.s.ends")}>
            <input id={`${id}-e`} className="in m" type="datetime-local" value={v.endsAt} disabled={!can} onChange={(e) => setV({ ...v, endsAt: e.target.value })} />
          </Field>
        </div>
      </div>
      <Field id={`${id}-r`} label={t("peer.s.rubric")}>
        <select id={`${id}-r`} className="in" value={v.rubricId ?? ""} disabled={!can} onChange={(e) => setV({ ...v, rubricId: e.target.value === "" ? null : e.target.value })}>
          <option value="">{t("peer.s.noRubric")}</option>
          {rubrics.map((r) => (
            <option key={str(r["id"])} value={str(r["id"])}>
              {str(r["title"])}
            </option>
          ))}
        </select>
      </Field>
      <label className="row" htmlFor={`${id}-l`}>
        <input id={`${id}-l`} type="checkbox" checked={v.lateAllowed} disabled={!can} onChange={(e) => setV({ ...v, lateAllowed: e.target.checked })} />
        {t("peer.s.late")}
      </label>
      <p className="tiny">{t("peer.s.hidden")}</p>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      {can ? (
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Btn
            kind="primary"
            small
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setProblem(null);
              savePeerSettings(port, d, assignment, v, t)
                .then(() => {
                  say(t("peer.s.saved"));
                  onSaved();
                })
                .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("staff.save")}
          </Btn>
        </div>
      ) : null}
    </Card>
  );
}

/** Who reviewed whom, for one peer review. */
export function PeerRoster({ port, d, assignmentId, now, onChanged }: { port: StaffPort; d: PeerData; assignmentId: unknown; now: string; onChanged: () => void }) {
  const { t } = useI18n();
  const zone = port.zone();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const p = peerOf(d, assignmentId, now);
  if (p === null) return null;
  const can = port.me().can("peer_assignments", "create") && port.me().can("peer_assignments", "update");
  const ends = str(p.assignment["peer_ends_at"]) || null;
  const window = windowState(ends, now);
  const run = (what: () => Promise<number>, words: (n: number) => string) => {
    setBusy(true);
    setProblem(null);
    what()
      .then((n) => {
        say(words(n));
        onChanged();
      })
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  const when = (iso: string) => `${fmtDay(iso, zone)}, ${fmtTime(iso, zone)}`;
  return (
    <Card
      title={t("peer.s.roster", { title: str(p.assignment["title"]) })}
      right={<Chip tone={window === "closed" ? "t-n" : "t-warn"}>{ends === null ? t("peer.s.noWindow") : window === "closed" ? t("peer.s.closedOn", { when: when(ends) }) : t("peer.s.endsOn", { when: when(ends) })}</Chip>}
    >
      <p className="tiny">{t("peer.s.rosterHelp", { work: p.work.length, reviews: p.lines.length })}</p>
      {p.lines.length === 0 ? (
        <p className="sub">{t("peer.s.none")}</p>
      ) : (
        <Table
          label={t("peer.s.rosterLabel")}
          cols={[t("peer.s.author"), t("peer.s.reviewer"), t("peer.s.state"), t("peer.s.feedback")]}
          rowKey={(i) => str(p.lines[i]!.task["id"])}
          rows={p.lines.map((l) => [
            <b>{l.author}</b>,
            l.reviewer,
            <span title={l.due === null ? undefined : t("peer.s.dueAt", { when: when(l.due) })}>
              <Chip tone={STATE_CHIP[l.state].tone}>{t(STATE_CHIP[l.state].key)}</Chip>
            </span>,
            l.feedback === null ? <span className="tiny">—</span> : <span className="tiny">{l.feedback.length > 90 ? `${l.feedback.slice(0, 89)}…` : l.feedback}</span>,
          ])}
        />
      )}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      {can ? (
        <div className="row wrap">
          <span className="tiny grow">{p.movable.size > 0 ? t("peer.s.movable", { n: p.movable.size, hours: REASSIGN_HOURS }) : p.short > 0 ? t("peer.s.short", { n: p.short }) : t("peer.s.allSet")}</span>
          {p.short > 0 && window !== "closed" ? (
            <Btn small disabled={busy} onClick={() => run(() => assignReviewers(port, d, assignmentId, new Date().toISOString(), t), (n) => t("peer.s.assigned", { n }))}>
              {t("peer.s.assign")}
            </Btn>
          ) : null}
          {p.movable.size > 0 ? (
            <Btn small kind="primary" disabled={busy} onClick={() => run(() => reassign(port, d, assignmentId, new Date().toISOString(), t), (n) => t("peer.s.reassigned", { n }))}>
              {t("peer.s.reassign")}
            </Btn>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

/** What a student's peers wrote about their work, for E8: context, never a mark. */
export function feedbackReceived(d: PeerData, personId: unknown): { title: string; reviewers: number; feedback: string[] }[] {
  const mine = d.submissions.filter((s) => same(s["person_id"], personId));
  return d.assignments
    .filter((a) => a["kind"] === "peer")
    .flatMap((a) => {
      const sub = mine.find((s) => same(s["assignment_id"], a["id"]));
      if (sub === undefined) return [];
      const tasks = d.tasks.filter((x) => same(x["submission_id"], sub["id"]));
      const feedback = d.reviews.filter((r) => tasks.some((x) => same(x["id"], r["peer_assignment_id"])) && r["submitted_at"] && r["hidden"] !== true).map((r) => str(r["feedback"]));
      return feedback.length === 0 ? [] : [{ title: str(a["title"]), reviewers: feedback.length, feedback }];
    });
}

/** E8's line: "Peer feedback she received · Context, not a mark". */
export function PeerContext({ d, personId }: { d: PeerData; personId: unknown }) {
  const { t } = useI18n();
  const got = feedbackReceived(d, personId);
  return (
    <section className="col" style={{ gap: 6 }} aria-label={t("peer.s.received")}>
      <div className="row">
        <h3 className="h3 grow">{t("peer.s.received")}</h3>
        <Chip>{t("peer.s.context")}</Chip>
      </div>
      {got.length === 0 ? (
        <p className="tiny">{t("peer.s.receivedNone")}</p>
      ) : (
        got.map((g) => (
          <p key={g.title} className="tiny">
            {g.title} · {t(g.reviewers === 1 ? "peer.s.reviewersOne" : "peer.s.reviewersMany", { n: g.reviewers })}:{" "}
            {g.feedback.map((f, i) => (
              <span key={i}>
                {i > 0 ? " · " : ""}"{f}"
              </span>
            ))}
          </p>
        ))
      )}
    </section>
  );
}
