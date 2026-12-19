/**
 * E9 Discussion and reviews (teachers, assistants, instructors, the head, the owner; comps P3 E9 +1024 and Kofi's E9k,
 * `designs/plan-92/build/p3.mjs:135–141`). Unanswered questions first, each answered in place. Reports about a post,
 * decided (keep, hide, remove) with a reason the author gets; the reporter is never named (D18). A report about an
 * instructor's post goes to the course's teachers, never to the instructor (E9k). Course reviews are Forms' responses,
 * read in Forms (DT15b-14). Map: `workplan/92-t15b/6-discussion.md`.
 */
import { useEffect, useId, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import { fmtDay, fmtTime } from "../../staff/format.ts";
import { Avatar, Btn, Card, Chip, Failed, Field, Loading, Mono, Note } from "../../staff/parts.tsx";
import type { Row, StaffMe, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";
import { ALL, CoursePick, inCourse } from "./CoursePick.tsx";
import { errText, myCourses, nameOf, nowOf, rowsIf, same, str, type Reach } from "./teach.ts";

export interface DiscussionData extends Reach {
  people: Row[];
  lessons: Row[];
  posts: Row[];
  reports: Row[];
  decisions: Row[];
}

export async function loadDiscussion(port: StaffPort): Promise<DiscussionData> {
  const refs = ["staff", "course_staff", "class_staff", "courses", "classes", "people", "lessons", "posts", "reports", "report_decisions"] as const;
  const [staff, courseStaff, classStaff, courses, classes, people, lessons, posts, reports, decisions] = await Promise.all(refs.map((r) => rowsIf(port, r)));
  return { staff: staff!, courseStaff: courseStaff!, classStaff: classStaff!, courses: courses!, classes: classes!, people: people!, lessons: lessons!, posts: posts!, reports: reports!, decisions: decisions! };
}

const courseSet = (d: DiscussionData, me: StaffMe) => new Set(myCourses(d, me).map((c) => str(c["id"])));

/**
 * Lesson questions with no answer yet (not hidden, not an answer themselves), oldest first. A study room's posts and the
 * class discussion are talk between students, not questions waiting for staff.
 */
export function unanswered(d: DiscussionData, me: StaffMe): Row[] {
  const mine = courseSet(d, me);
  return d.posts
    .filter((p) => mine.has(str(p["course_id"])) && (p["parent_id"] === null || p["parent_id"] === undefined) && p["hidden"] !== true && str(p["answered_at"]) === "" && p["person_id"] !== null && p["person_id"] !== undefined && p["lesson_id"] !== null && p["lesson_id"] !== undefined)
    .sort((a, b) => str(a["created_at"]).localeCompare(str(b["created_at"])));
}

/** Answer a question as staff: the answer under it, and the question stamped answered. */
export async function answer(port: StaffPort, post: Row, text: string, now: string, t: T): Promise<Row> {
  const body = text.trim();
  if (body === "") throw new Error(t("e9.needText"));
  const made = await port.create("posts", { course_id: post["course_id"], lesson_id: post["lesson_id"] ?? null, room_id: post["room_id"] ?? null, parent_id: post["id"], staff_author: port.me().id, body: body.slice(0, 20000) });
  await port.update("posts", post["id"], { answered_at: now });
  return made;
}

export const DECISIONS = ["kept", "hidden", "removed"] as const;
export type Decision = (typeof DECISIONS)[number];
/** The reasons an author may be given (the comp's three, and none for a post kept). */
export const REASONS = ["off_topic", "rude", "private"] as const;

/** Reports about posts on this person's courses: open first, then decided, newest first within each. */
export function reportsOf(d: DiscussionData, me: StaffMe): { open: Row[]; decided: Row[] } {
  const mine = courseSet(d, me);
  const on = d.reports.filter((r) => mine.has(str(d.posts.find((p) => same(p["id"], r["post_id"]))?.["course_id"])));
  const newest = (a: Row, b: Row) => str(b["created_at"]).localeCompare(str(a["created_at"]));
  return { open: on.filter((r) => r["state"] === "open").sort(newest), decided: on.filter((r) => r["state"] !== "open").sort(newest) };
}

/**
 * Decide a report (D18): the decision with the reason the author gets, by this person; the post hidden unless kept
 * (hidden: only its author sees it, with the reason; removed: nobody does); the report closed.
 */
export async function decide(port: StaffPort, d: DiscussionData, report: Row, decision: Decision, reason: string, t: T): Promise<Row> {
  if (report["state"] !== "open") throw new Error(t("e9.decided"));
  if (decision !== "kept" && reason.trim() === "") throw new Error(t("e9.needReason"));
  const post = d.posts.find((p) => same(p["id"], report["post_id"]));
  if (post === undefined) throw new Error(t("e9.noPost"));
  const made = await port.create("report_decisions", { report_id: report["id"], decision, reason: decision === "kept" ? null : reason.trim().slice(0, 300), decided_by: port.me().id });
  if (decision !== "kept" && post["hidden"] !== true) await port.update("posts", post["id"], { hidden: true });
  await port.update("reports", report["id"], { state: "decided" });
  return made;
}

/** Who wrote a post: the student, or the member of staff (an instructor's post is marked so: E9k). */
export function authorOf(d: DiscussionData, post: Row, unnamed: string): { name: string; instructor: boolean } {
  if (str(post["staff_author"]) !== "") {
    const s = d.staff.find((x) => same(x["user_id"], post["staff_author"]));
    return { name: str(s?.["name"]) || unnamed, instructor: s?.["kind"] === "instructor" };
  }
  return { name: nameOf(d.people, post["person_id"], unnamed, post), instructor: false };
}

export default function Discussion({ port, preload, open: startOpen = null }: ScreenProps & { preload?: DiscussionData; open?: string | null }) {
  const { t } = useI18n();
  const [d, setD] = useState<DiscussionData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [answering, setAnswering] = useState<string | null>(startOpen);
  const [course, setCourse] = useState<string>(ALL);
  const me = port.me();
  const load = () => {
    setError(null);
    loadDiscussion(port)
      .then(setD)
      .catch((e: unknown) => setError(errText(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [port]);

  const title = t("e9.title");
  if (!me.can("posts", "update")) return <Page title={title}>{<Note>{t("e9.notYours")}</Note>}</Page>;
  if (error !== null) return <Page title={title}>{<Failed message={error} onRetry={load} />}</Page>;
  if (d === null) return <Page title={title}>{<Loading />}</Page>;
  const zone = port.zone();
  const questions = unanswered(d, me).filter((p) => inCourse(course, p["course_id"]));
  const postCourse = (r: Row) => d.posts.find((p) => same(p["id"], r["post_id"]))?.["course_id"];
  const all = reportsOf(d, me);
  const reports = { open: all.open.filter((r) => inCourse(course, postCourse(r))), decided: all.decided.filter((r) => inCourse(course, postCourse(r))) };
  const picker = <CoursePick courses={myCourses(d, me)} value={course} onPick={setCourse} />;
  const lesson = (id: unknown) => str(d.lessons.find((l) => same(l["id"], id))?.["title"]);
  const courseTitle = (id: unknown) => str(d.courses.find((c) => same(c["id"], id))?.["title"]);
  const unnamed = t("e8.aStudent");
  const when = (v: unknown) => `${fmtDay(str(v), zone)} ${fmtTime(str(v), zone)}`;

  const qCard = (
    <Card title={t("e9.unanswered")} right={<Chip tone={questions.length > 0 ? "t-warn" : "t-n"}>{String(questions.length)}</Chip>}>
      {questions.length === 0 ? <p className="tiny">{t("e9.allAnswered")}</p> : null}
      {questions.map((p) => {
        const who = authorOf(d, p, unnamed).name;
        return (
          <div key={str(p["id"])} className="card pad-s col" style={{ gap: 6 }}>
            <div className="row">
              <Avatar name={who} size={26} />
              <b className="grow">{who}</b>
              <span className="tiny">
                <Mono>{when(p["created_at"])}</Mono>
              </span>
            </div>
            <p className="tiny">{p["lesson_id"] !== null && p["lesson_id"] !== undefined ? lesson(p["lesson_id"]) : p["room_id"] !== null && p["room_id"] !== undefined ? t("e9.room") : t("e9.classDiscussion")} · {courseTitle(p["course_id"])}</p>
            <p>{str(p["body"])}</p>
            {answering === str(p["id"]) ? (
              <AnswerForm port={port} post={p} onClose={() => setAnswering(null)} onDone={load} />
            ) : (
              <div>
                <Btn small icon="reply" onClick={() => setAnswering(str(p["id"]))}>
                  {t("e9.answer")}
                </Btn>
              </div>
            )}
          </div>
        );
      })}
    </Card>
  );

  const canDecide = me.can("report_decisions", "create") && me.can("reports", "update");
  const rCard = (
    <div className="col" style={{ gap: 16 }}>
      {canDecide ? (
        <Card title={t("e9.reports")} right={<Chip tone={reports.open.length > 0 ? "t-warn" : "t-n"}>{String(reports.open.length)}</Chip>}>
          {reports.open.length === 0 ? <p className="tiny">{t("e9.noReports")}</p> : null}
          {reports.open.map((r) => (
            <ReportForm key={str(r["id"])} port={port} d={d} report={r} onDone={load} />
          ))}
          {reports.decided.slice(0, 5).map((r) => {
            const post = d.posts.find((p) => same(p["id"], r["post_id"]));
            const dec = d.decisions.find((x) => same(x["report_id"], r["id"]));
            const by = str(d.staff.find((s) => same(s["user_id"], dec?.["decided_by"]))?.["name"]).split(" ")[0];
            return (
              <div key={str(r["id"])} className="col" style={{ gap: 4, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                <p>
                  {post !== undefined ? authorOf(d, post, unnamed).name : ""}, <Mono>{when(post?.["created_at"] ?? r["created_at"])}</Mono>. {t("e9.reasonWas", { reason: t(`e9.r.${str(r["reason"])}` as never) })}
                </p>
                <p className="tiny">
                  <Chip tone={dec?.["decision"] === "kept" ? "t-n" : "t-warn"}>{t(`e9.d.${str(dec?.["decision"]) || "kept"}` as never)}</Chip>{" "}
                  {str(dec?.["reason"]) !== "" ? `· ${str(dec?.["reason"])} ` : ""}
                  {by !== "" ? t("e9.by", { name: by! }) : ""}
                </p>
              </div>
            );
          })}
          <p className="tiny">{t("e9.reporterHidden")}</p>
        </Card>
      ) : (
        <Card title={t("e9.reports")}>
          <Note icon="shield">{me.role === "instructor" ? t("e9.kofi") : t("e9.reportsToTeachers")}</Note>
        </Card>
      )}
      <Card title={t("e9.reviews")}>
        <p className="tiny">{t("e9.reviewsInForms")}</p>
        {myCourses(d, me)
          .filter((c) => c["state"] === "published" && inCourse(course, c["id"]))
          .map((c) => (
            <div key={str(c["id"])} className="row">
              <span className="grow">{str(c["title"])}</span>
              <Chip tone={c["reviews_on"] === false ? "t-n" : "t-pos"}>{c["reviews_on"] === false ? t("e9.reviewsOff") : t("e9.reviewsOn")}</Chip>
            </div>
          ))}
      </Card>
    </div>
  );

  return (
    <Page title={title} picker={picker}>
      <div className="s-cols even">
        {qCard}
        {rCard}
      </div>
    </Page>
  );
}

function AnswerForm({ port, post, onClose, onDone }: { port: StaffPort; post: Row; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="col" style={{ gap: 8 }}>
      <Field id={`${id}-a`} label={t("e9.yourAnswer")}>
        <textarea id={`${id}-a`} className="in" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn small kind="quiet" onClick={onClose}>
          {t("staff.cancel")}
        </Btn>
        <Btn
          small
          kind="primary"
          icon="send"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setProblem(null);
            answer(port, post, text, nowOf(port), t)
              .then(() => {
                say(t("e9.answered"));
                onClose();
                onDone();
              })
              .catch((e: unknown) => setProblem(errText(e)))
              .finally(() => setBusy(false));
          }}
        >
          {t("e9.send")}
        </Btn>
      </div>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </div>
  );
}

function ReportForm({ port, d, report, onDone }: { port: StaffPort; d: DiscussionData; report: Row; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const zone = port.zone();
  const post = d.posts.find((p) => same(p["id"], report["post_id"]));
  const author = post === undefined ? { name: "", instructor: false } : authorOf(d, post, t("e8.aStudent"));
  const [decision, setDecision] = useState<Decision>("hidden");
  const [reason, setReason] = useState<string>(t(`e9.give.${report["reason"] === "rude" ? "rude" : "off_topic"}` as never));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const where = post === undefined ? "" : post["lesson_id"] !== null && post["lesson_id"] !== undefined ? str(d.lessons.find((l) => same(l["id"], post["lesson_id"]))?.["title"]) : t("e9.classDiscussion");
  return (
    <div className="col" style={{ gap: 8 }}>
      <p className="tiny">
        {t("e9.reportIn", { where })}
        {author.instructor ? ` · ${t("e9.aboutInstructor", { name: author.name })}` : ""}
      </p>
      <p>
        {author.name}, <Mono>{`${fmtDay(str(post?.["created_at"]), zone)}, ${fmtTime(str(post?.["created_at"]), zone)}`}</Mono>. {t("e9.reasonWas", { reason: t(`e9.r.${str(report["reason"])}` as never) })}
      </p>
      {post !== undefined ? <blockquote className="card pad-s" style={{ margin: 0, background: "var(--surface-2)" }}>{str(post["body"])}</blockquote> : null}
      <fieldset className="col" style={{ border: "none", padding: 0, margin: 0, gap: 8 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}>
          {t("e9.decision")}
        </legend>
        {DECISIONS.map((k) => (
          <label key={k} className="row" style={{ gap: 8, alignItems: "flex-start" }}>
            <input type="radio" name={`${id}-d`} checked={decision === k} onChange={() => setDecision(k)} />
            <span>
              {t(`e9.d.${k}` as never)}
              <br />
              <span className="tiny">{t(`e9.dh.${k}` as never)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {decision !== "kept" ? (
        <Field id={`${id}-r`} label={t("e9.authorReason")}>
          <select id={`${id}-r`} className="in" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((k) => (
              <option key={k} value={t(`e9.give.${k}` as never)}>
                {t(`e9.give.${k}` as never)}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <div>
        <Btn
          small
          kind="primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setProblem(null);
            decide(port, d, report, decision, reason, t)
              .then(() => {
                say(t("e9.decidedSaid"));
                onDone();
              })
              .catch((e: unknown) => setProblem(errText(e)))
              .finally(() => setBusy(false));
          }}
        >
          {t("e9.decide")}
        </Btn>
      </div>
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </div>
  );
}
