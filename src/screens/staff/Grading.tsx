/**
 * E8 Grading, "save and next" (teachers, assistants, instructors, the head, the owner; comp P3 E8 +1024 +Arabic,
 * `designs/plan-92/build/p3.mjs:113–126`). The queue: work handed in and quiz essays waiting, oldest first. The piece
 * on show: the student's text (an essay's text is in Forms' answers: DT15b-10), the rubric's points or one mark, a
 * comment, the total with the engine's scored part, "Save and next". Beside it the engine's scored part, read-only
 * (LA5: the score is the engine's), and the peer feedback the student received, context and never a mark (D7, T18's
 * panel); a peer-review piece also shows who reviewed whom (T18's roster). Map: `workplan/92-t15b/5-grading.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { parseMark } from "../../lib/gradebook.ts";
import { Page } from "../../staff/Frame.tsx";
import { fmtDay, fmtTime } from "../../staff/format.ts";
import { Avatar, Btn, Card, Chip, Failed, Field, Loading, Mono, Note, Table } from "../../staff/parts.tsx";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";
import { scaleOf, scaleWords } from "./Gradebook.tsx";
import { loadPeer, PeerContext, PeerRoster, type PeerData } from "./Peer.tsx";
import { ALL, CoursePick, inCourse } from "./CoursePick.tsx";
import { errText, myCourses, nameOf, nowOf, num, rowsIf, same, str, type Reach } from "./teach.ts";

export interface GradingData extends Reach {
  settings: Row | null;
  people: Row[];
  assignments: Row[];
  submissions: Row[];
  attempts: Row[];
  rubrics: Row[];
  categories: Row[];
  items: Row[];
  grades: Row[];
}

export async function loadGrading(port: StaffPort): Promise<GradingData> {
  const refs = ["settings", "staff", "course_staff", "class_staff", "courses", "classes", "people", "assignments", "submissions", "attempts", "rubrics", "grade_categories", "grade_items", "grades"] as const;
  const [settings, staff, courseStaff, classStaff, courses, classes, people, assignments, submissions, attempts, rubrics, categories, items, grades] = await Promise.all(refs.map((r) => rowsIf(port, r)));
  return { settings: settings![0] ?? null, staff: staff!, courseStaff: courseStaff!, classStaff: classStaff!, courses: courses!, classes: classes!, people: people!, assignments: assignments!, submissions: submissions!, attempts: attempts!, rubrics: rubrics!, categories: categories!, items: items!, grades: grades! };
}

export interface Piece {
  /** `s<id>` for a submission, `a<id>` for a quiz attempt's essay. */
  key: string;
  kind: "work" | "essay";
  row: Row;
  assignment: Row;
  course: Row | undefined;
  personId: unknown;
  handedIn: string;
}

/**
 * What waits for a mark, oldest first: work handed in (not yet returned or graded), and quiz attempts whose essay waits
 * with no grade on the attempt yet; on the courses this person teaches.
 */
export function queueOf(d: GradingData, me: StaffMe): Piece[] {
  const courses = new Set(myCourses(d, me).map((c) => str(c["id"])));
  const graded = new Set(d.grades.map((g) => str(g["attempt_id"])).filter((x) => x !== ""));
  const course = (id: unknown) => d.courses.find((c) => same(c["id"], id));
  const work: Piece[] = d.submissions
    .filter((s) => s["state"] === "handed_in" && courses.has(str(s["course_id"])))
    .flatMap((s) => {
      const a = d.assignments.find((x) => same(x["id"], s["assignment_id"]));
      return a === undefined ? [] : [{ key: `s${str(s["id"])}`, kind: "work" as const, row: s, assignment: a, course: course(a["course_id"]), personId: s["person_id"], handedIn: str(s["handed_in_at"]) }];
    });
  const essays: Piece[] = d.attempts
    .filter((x) => x["essay_waiting"] === true && x["state"] !== "void" && str(x["handed_in_at"]) !== "" && !graded.has(str(x["id"])) && courses.has(str(x["course_id"])))
    .flatMap((x) => {
      const a = d.assignments.find((y) => same(y["id"], x["assignment_id"]));
      return a === undefined ? [] : [{ key: `a${str(x["id"])}`, kind: "essay" as const, row: x, assignment: a, course: course(a["course_id"]), personId: x["person_id"], handedIn: str(x["handed_in_at"]) }];
    });
  return [...work, ...essays].sort((a, b) => a.handedIn.localeCompare(b.handedIn) || a.key.localeCompare(b.key));
}

export interface Criterion {
  name: string;
  max: number;
}

/** The rubric's criteria that carry points; none means one mark for the whole piece. */
export function criteriaOf(d: GradingData, assignment: Row): Criterion[] {
  const rubric = d.rubrics.find((r) => same(r["id"], assignment["rubric_id"]));
  const list = Array.isArray(rubric?.["criteria"]) ? (rubric!["criteria"] as { name?: unknown; levels?: { points?: unknown }[] }[]) : [];
  return list.map((c) => ({ name: str(c.name), max: Math.max(0, ...(c.levels ?? []).map((l) => num(l.points) ?? 0)) })).filter((c) => c.max > 0);
}

/** What the teacher marks out of: an essay is what the quiz is worth beyond its scored part; work, its points or 100. */
export function outOfOf(p: Piece): number {
  const points = num(p.assignment["points"]);
  if (p.kind === "essay") {
    const scoredOf = num(p.row["score_of"]);
    return points !== null && scoredOf !== null ? Math.max(0, points - scoredOf) : points ?? 100;
  }
  return points ?? 100;
}

export interface Total {
  mark: number;
  outOf: number;
  /** With the engine's scored part, for an essay. */
  whole: number;
  wholeOf: number;
  percent: number;
}

/** The marks as typed (one per criterion, or one), checked, added up, with the scored part. */
export function totalOf(p: Piece, criteria: readonly Criterion[], typed: readonly string[], t: T): Total {
  const outOf = criteria.length > 0 ? criteria.reduce((a, c) => a + c.max, 0) : outOfOf(p);
  const parts = criteria.length > 0 ? criteria.map((c, i) => ({ text: typed[i] ?? "", max: c.max, name: c.name })) : [{ text: typed[0] ?? "", max: outOf, name: t("e8.mark") }];
  let mark = 0;
  for (const part of parts) {
    const parsed = parseMark(part.text, part.max);
    if (!parsed.ok || parsed.mark === null) throw new Error(t("e8.badMark", { name: part.name, max: part.max }));
    mark += parsed.mark;
  }
  mark = Math.round(mark * 100) / 100;
  const scored = p.kind === "essay" ? (num(p.row["score"]) ?? 0) : 0;
  const scoredOf = p.kind === "essay" ? (num(p.row["score_of"]) ?? 0) : 0;
  const whole = Math.round((mark + scored) * 100) / 100;
  const wholeOf = outOf + scoredOf;
  return { mark, outOf, whole, wholeOf, percent: wholeOf > 0 ? Math.round((whole / wholeOf) * 100) : 0 };
}

/** The gradebook item a piece of work's mark goes to; made (out of the work's points) when there is none yet. */
export async function itemFor(port: StaffPort, d: GradingData, assignment: Row, t: T): Promise<Row> {
  const had = d.items.find((i) => same(i["assignment_id"], assignment["id"]));
  if (had !== undefined) return had;
  if (!port.me().can("grade_items", "create")) throw new Error(t("e8.noItem", { title: str(assignment["title"]) }));
  const cats = d.categories.filter((c) => same(c["course_id"], assignment["course_id"]));
  const want = assignment["kind"] === "quiz" ? /quiz|test|check/i : /home|work|class/i;
  const cat = cats.find((c) => want.test(str(c["name"])));
  const position = d.items.filter((i) => same(i["course_id"], assignment["course_id"])).reduce((m, i) => Math.max(m, num(i["position"]) ?? 0), 0) + 1;
  return port.create("grade_items", { course_id: assignment["course_id"], category_id: cat?.["id"] ?? null, assignment_id: assignment["id"], title: str(assignment["title"]).slice(0, 140), out_of: num(assignment["points"]) ?? 100, position, typed: false });
}

/**
 * Save a mark (the teacher's part, LA5): the grade on the work's gradebook item, as the whole on the item's scale, with
 * the comment, named to the person who marked it and shown to the student; handed-in work moves to graded.
 */
export async function saveGrade(port: StaffPort, d: GradingData, p: Piece, total: Total, comment: string, now: string, t: T): Promise<Row> {
  const item = await itemFor(port, d, p.assignment, t);
  const itemOf = num(item["out_of"]) ?? total.wholeOf;
  const mark = total.wholeOf > 0 ? Math.round((total.whole / total.wholeOf) * itemOf * 100) / 100 : total.whole;
  const values = {
    mark,
    comment: comment.trim() === "" ? null : comment.trim(),
    graded_by: port.me().id,
    graded_at: now,
    released: true,
    ...(p.kind === "essay" ? { attempt_id: p.row["id"] } : { submission_id: p.row["id"] }),
  };
  const was = d.grades.find((g) => same(g["grade_item_id"], item["id"]) && same(g["person_id"], p.personId));
  const grade = was === undefined ? await port.create("grades", { grade_item_id: item["id"], course_id: p.assignment["course_id"], person_id: p.personId, ...values }) : await port.update("grades", was["id"], values);
  if (p.kind === "work") await port.update("submissions", p.row["id"], { state: "graded" });
  return grade;
}

/** Forms' page for a quiz's questions and answers (CR-FORMS-2, CR-FORMS-3), back to this screen. */
export const formsLink = (formId: unknown) => `/add-ons/forms/forms/quizzes/${encodeURIComponent(str(formId))}?from=${encodeURIComponent("/apps/learning-platform/staff/grading")}`;

export default function Grading({ port, preload, peer: peerPreload, open: startOpen = null }: ScreenProps & { preload?: GradingData; peer?: PeerData | null; open?: string | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<GradingData | null>(preload ?? null);
  const [peer, setPeer] = useState<PeerData | null>(peerPreload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(startOpen);
  const [course, setCourse] = useState<string>(ALL);
  const me = port.me();
  const load = () => {
    setError(null);
    Promise.all([loadGrading(port), me.can("peer_assignments", "read") ? loadPeer(port) : Promise.resolve(null)])
      .then(([x, p]) => {
        setD(x);
        setPeer(p);
      })
      .catch((e: unknown) => setError(errText(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("staffnav.grading");
  if (!me.can("grades", "create")) return <Page title={title}>{<Note>{t("e8.notYours")}</Note>}</Page>;
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;
  const zone = port.zone();
  const queue = queueOf(d, me).filter((q) => inCourse(course, q.assignment["course_id"]));
  const picker = <CoursePick courses={myCourses(d, me)} value={course} onPick={(k) => (setCourse(k), setOpen(null))} />;
  const piece = queue.find((q) => q.key === open) ?? queue[0];
  const who = (id: unknown, row?: Row) => nameOf(d.people, id, t("e8.aStudent"), row);
  const when = (v: string) => `${fmtDay(v, zone)}, ${fmtTime(v, zone)}`;

  const queueCard = (
    <Card title={t("e8.queue")} right={<Chip tone={queue.length > 0 ? "t-warn" : "t-n"}>{String(queue.length)}</Chip>}>
      {queue.length === 0 ? (
        <p className="tiny">{t("e8.nothing")}</p>
      ) : (
        <ul className="col" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
          {queue.map((q) => (
            <li key={q.key}>
              <button type="button" className="row card pad-s" aria-current={q.key === piece?.key ? "true" : undefined} style={{ width: "100%", textAlign: "start", color: "var(--fg)", cursor: "pointer", ...(q.key === piece?.key ? { borderColor: "var(--accent)" } : {}) }} onClick={() => setOpen(q.key)}>
                <Avatar name={who(q.personId, q.row)} size={26} />
                <span className="grow">
                  <b>{who(q.personId, q.row)}</b>
                  <br />
                  <span className="tiny">
                    {str(q.assignment["title"])}
                    {q.kind === "essay" ? ` · ${t("e8.essay")}` : ""} · <Mono>{when(q.handedIn)}</Mono>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  if (piece === undefined)
    return (
      <Page title={title} picker={picker}>
        {queueCard}
      </Page>
    );

  const next = () => {
    const i = queue.findIndex((q) => q.key === piece.key);
    setOpen(queue[i + 1]?.key ?? null);
    load();
  };

  return (
    <Page title={title} picker={picker}>
      <div className="s-cols grade">
        {queueCard}
        <MarkCard key={piece.key} port={port} d={d} piece={piece} who={who(piece.personId, piece.row)} onSaved={next} />
        <div className="col" style={{ gap: 16 }}>
          {piece.kind === "essay" ? (
            <Card title={t("e8.scored")} right={num(piece.row["score"]) !== null ? <Mono>{`${num(piece.row["score"])} / ${num(piece.row["score_of"]) ?? "—"}`}</Mono> : undefined}>
              <p className="tiny">
                {t("e8.readOnly", { n: str(piece.row["n"]) || "1" })} <Mono>{when(piece.handedIn)}</Mono>.
              </p>
              {num(piece.row["score"]) === null ? <p className="tiny">{t("e8.notScored")}</p> : null}
              <p className="tiny">{t("e8.keyInForms")}</p>
              {str(piece.assignment["form_id"]) !== "" ? (
                <a className="btn btn-sm" href={formsLink(piece.assignment["form_id"])}>
                  {t("e8.openAnswers")}
                </a>
              ) : null}
            </Card>
          ) : null}
          {peer !== null ? (
            <Card>
              <PeerContext d={peer} personId={piece.personId} />
            </Card>
          ) : null}
          {peer !== null && piece.assignment["kind"] === "peer" ? <PeerRoster port={port} d={peer} assignmentId={piece.assignment["id"]} now={nowOf(port)} onChanged={load} /> : null}
        </div>
      </div>
    </Page>
  );
}

function MarkCard({ port, d, piece, who, onSaved }: { port: StaffPort; d: GradingData; piece: Piece; who: string; onSaved: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const criteria = criteriaOf(d, piece.assignment);
  const [typed, setTyped] = useState<string[]>(criteria.length > 0 ? criteria.map(() => "") : [""]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const course = piece.course;
  const scale = course === undefined ? null : { scale: scaleOf(course), pass: num(course["pass_mark"]) ?? num(d.settings?.["academy_pass"]) };
  let total: Total | null = null;
  try {
    total = totalOf(piece, criteria, typed, t);
  } catch {
    total = null;
  }
  const outOf = criteria.length > 0 ? criteria.reduce((a, c) => a + c.max, 0) : outOfOf(piece);
  const first = who.split(" ")[0]!;
  const body = str(piece.row["body"]);
  const files = Array.isArray(piece.row["files"]) ? (piece.row["files"] as unknown[]) : [];

  return (
    <Card title={`${who} · ${str(piece.assignment["title"])}${piece.kind === "essay" ? ` · ${t("e8.essay")}` : ""}`} right={scale !== null ? <Chip>{scaleWords(scale, t)}</Chip> : undefined}>
      {piece.kind === "work" ? (
        body === "" ? (
          <p className="tiny">{t("e8.noText")}</p>
        ) : (
          <blockquote className="card pad-s" style={{ background: "var(--surface-2)", margin: 0, whiteSpace: "pre-wrap" }}>
            {body}
          </blockquote>
        )
      ) : (
        <Note icon="info">{t("e8.essayInForms")}</Note>
      )}
      {files.length > 0 ? <p className="tiny">{t("e8.files", { n: files.length })}</p> : null}
      {criteria.length > 0 ? (
        <Table
          label={t("e8.rubric")}
          cols={[t("e8.rubric"), t("e8.points")]}
          rows={criteria.map((c, i) => [
            c.name,
            <span className="row" style={{ gap: 6 }}>
              <input className="in m" inputMode="decimal" aria-label={t("e8.pointsFor", { name: c.name })} style={{ width: 64, minHeight: 34 }} value={typed[i] ?? ""} onChange={(e) => setTyped(typed.map((x, k) => (k === i ? e.target.value : x)))} />
              <span className="tiny">/ {c.max}</span>
            </span>,
          ])}
        />
      ) : (
        <Field id={`${id}-m`} label={t("e8.markOutOf", { of: outOf })}>
          <input id={`${id}-m`} className="in m" inputMode="decimal" style={{ width: 110 }} value={typed[0] ?? ""} onChange={(e) => setTyped([e.target.value])} />
        </Field>
      )}
      <Field id={`${id}-c`} label={t("e8.commentTo", { name: first })}>
        <textarea id={`${id}-c`} className="in" maxLength={5000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <div className="row wrap">
        <span className="tiny grow">
          {total === null ? (
            t("e8.typeMarks")
          ) : piece.kind === "essay" ? (
            <>
              {t("e8.essayTotal")} <Mono>{`${total.mark} / ${total.outOf}`}</Mono> · {t("e8.withScored")} <Mono>{`${total.whole} / ${total.wholeOf} = ${total.percent}%`}</Mono>
            </>
          ) : (
            <Mono>{`${total.mark} / ${total.outOf} = ${total.percent}%`}</Mono>
          )}
        </span>
        <Btn
          kind="primary"
          icon="arrow-right"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setProblem(null);
            Promise.resolve()
              .then(() => saveGrade(port, d, piece, totalOf(piece, criteria, typed, t), comment, nowOf(port), t))
              .then(() => {
                say(t("e8.saved", { name: who }));
                onSaved();
              })
              .catch((e: unknown) => setProblem(errText(e)))
              .finally(() => setBusy(false));
          }}
        >
          {t("e8.saveNext")}
        </Btn>
      </div>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Card>
  );
}
