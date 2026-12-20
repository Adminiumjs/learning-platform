/**
 * S9 Discussion (P1 S9, S9s): a course's lesson questions and its class
 * discussion; All, Unanswered, Mine; a staff answer under its question; a
 * post the teachers hid is shown to its author alone, with the reason. Report
 * a post: the teachers decide, and the author is never told who reported it
 * (D18).
 *
 * Posts are rows of a course the learner holds, read through it (LA1, LA35).
 */
import { useState } from "react";

import { TabPanel, Tabs } from "../../../components/Tabs.tsx";
import { Avatar, Btn, Chip, Field, Mono, Note, Radio } from "../../../components/ui.tsx";
import type { Post, ReportReason, School } from "../../../data/port.ts";
import { dayOf, timeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";

export type TalkTab = "lesson" | "class";
export type TalkFilter = "all" | "unanswered" | "mine";

/** "Sat 10 Oct 18:02", in the school's zone. */
export function Stamp({ at, school }: { at: string; school: School }) {
  const { locale } = useI18n();
  return (
    <span className="tiny">
      <Mono>
        {dayOf(locale, zonedDay(at, school.zone))} {timeOf(locale, at, school.zone)}
      </Mono>
    </span>
  );
}

export function PostCard({ post, school, lessonLine = true, sending = false, onReply, onReport }: { post: Post; school: School; lessonLine?: boolean; sending?: boolean; onReply: (body: string) => void; onReport: () => void }) {
  const { t } = useI18n();
  const [reply, setReply] = useState<string | null>(null);
  if (post.hidden !== null)
    return (
      <article className="card pad-s col" style={{ gap: 8 }}>
        <Note tone="t-warn" icon="eye-off">
          <b>{post.hidden.reason === null ? t("talk.hidden") : t("talk.hiddenWhy", { reason: post.hidden.reason.toLowerCase() })}</b> {t("talk.hiddenOnlyYou")}
        </Note>
        <p className="post-hidden">{post.body}</p>
      </article>
    );
  return (
    <article className="card pad-s col post" style={{ gap: 8 }}>
      <div className="row">
        <Avatar name={post.by} size={28} />
        <b className="grow">{post.by}</b>
        <Stamp at={post.at} school={school} />
      </div>
      {lessonLine && post.lesson !== null ? <p className="tiny">{post.lesson}</p> : null}
      <p dir="auto">{post.body}</p>
      {post.answer !== null ? (
        <div className="card pad-s answer">
          <div className="row">
            <Avatar name={post.answer.by} size={26} />
            <b>{post.answer.by}</b>
            {post.answer.role !== null ? <Chip tone="t-acc">{t(post.answer.role === "teacher" ? "talk.teacher" : "talk.assistant")}</Chip> : null}
          </div>
          <p dir="auto">{post.answer.body}</p>
        </div>
      ) : (
        <span>
          <Chip tone="t-warn">{t("talk.unanswered")}</Chip>
        </span>
      )}
      {reply !== null ? (
        <form
          className="col"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (reply.trim() === "") return;
            onReply(reply.trim());
            setReply(null);
          }}
        >
          <Field id={`reply-${post.id}`} label={t("talk.replyTo", { name: post.by.split(" ")[0] ?? post.by })}>
            <textarea id={`reply-${post.id}`} className="in" value={reply} onChange={(e) => setReply(e.target.value)} autoFocus />
          </Field>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn small kind="quiet" onClick={() => setReply(null)}>
              {t("talk.cancel")}
            </Btn>
            <Btn small kind="primary" type="submit" icon="send" disabled={sending || reply.trim() === ""}>
              {t("talk.send")}
            </Btn>
          </div>
        </form>
      ) : (
        <div className="row">
          <Btn small kind="quiet" icon="reply" onClick={() => setReply("")}>
            {t("talk.reply")}
          </Btn>
          <span className="grow" />
          {post.mine ? null : (
            <Btn small kind="quiet" icon="flag" onClick={onReport}>
              {t("talk.report")}
            </Btn>
          )}
        </div>
      )}
    </article>
  );
}

export interface DiscussionProps {
  school: School;
  courses: readonly { id: string; title: string }[];
  courseId: string;
  tab: TalkTab;
  filter: TalkFilter;
  posts: Post[] | null;
  /** The course's lessons, for "Ask a question" on the lesson tab. */
  lessons: readonly { id: string; title: string }[];
  sending: string | null;
  onCourse: (id: string) => void;
  onTab: (tab: TalkTab) => void;
  onFilter: (f: TalkFilter) => void;
  onAsk: (lessonId: string | null, body: string) => void;
  onReply: (post: Post, body: string) => void;
  onReport: (post: Post) => void;
  /** S10, when the rooms are offered here. */
  onRooms?: () => void;
}

export default function Discussion(p: DiscussionProps) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState("");
  const [lesson, setLesson] = useState("");
  const shown = (p.posts ?? []).filter((x) => (p.filter === "unanswered" ? x.answer === null && x.hidden === null : p.filter === "mine" ? x.mine : true));
  const filters: { key: TalkFilter; label: string }[] = [
    { key: "all", label: t("talk.all") },
    { key: "unanswered", label: t("talk.unansweredFilter") },
    { key: "mine", label: t("talk.mine") },
  ];
  return (
    <div className="col page" style={{ gap: 16 }}>
      <div className="pageh">
        <h1 className="h1 grow">{t("talk.title")}</h1>
        {p.onRooms !== undefined ? (
          <Btn icon="users" onClick={p.onRooms}>
            {t("rooms.title")}
          </Btn>
        ) : null}
        <Btn kind="primary" icon="plus" onClick={() => setAsking(true)} aria-expanded={asking}>
          {p.tab === "lesson" ? t("talk.askQuestion") : t("talk.write")}
        </Btn>
      </div>
      {p.courses.length > 1 ? (
        <Field id="talk-course" label={t("talk.course")}>
          <select id="talk-course" className="in talk-course" value={p.courseId} onChange={(e) => p.onCourse(e.target.value)}>
            {p.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Tabs
        id="talk-tabs"
        label={t("talk.tabs")}
        items={[
          { key: "lesson", label: t("talk.lessonQuestions") },
          { key: "class", label: t("talk.classDiscussion") },
        ]}
        selected={p.tab}
        onSelect={p.onTab}
      />
      <TabPanel id="talk-tabs" selected={p.tab}>
        {asking ? (
          <form
            className="card pad col"
            style={{ gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim() === "" || (p.tab === "lesson" && lesson === "")) return;
              p.onAsk(p.tab === "lesson" ? lesson : null, text.trim());
              setText("");
              setAsking(false);
            }}
          >
            {p.tab === "lesson" ? (
              <Field id="ask-lesson-pick" label={t("talk.whichLesson")}>
                <select id="ask-lesson-pick" className="in" value={lesson} onChange={(e) => setLesson(e.target.value)} required>
                  <option value="">{t("talk.pickLesson")}</option>
                  {p.lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field id="ask-text" label={p.tab === "lesson" ? t("talk.yourQuestion") : t("talk.yourPost")}>
              <textarea id="ask-text" className="in" value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <p className="tiny">{t("talk.seenBy")}</p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Btn kind="quiet" onClick={() => setAsking(false)}>
                {t("talk.cancel")}
              </Btn>
              <Btn kind="primary" type="submit" icon="send" disabled={p.sending === "ask" || text.trim() === "" || (p.tab === "lesson" && lesson === "")}>
                {t("talk.send")}
              </Btn>
            </div>
          </form>
        ) : null}
        <div className="row wrap" role="group" aria-label={t("talk.show")}>
          {filters.map((f) => (
            <Btn key={f.key} small kind={p.filter === f.key ? "primary" : "plain"} aria-pressed={p.filter === f.key} onClick={() => p.onFilter(f.key)}>
              {f.label}
            </Btn>
          ))}
        </div>
        {p.posts === null ? (
          <p className="tiny">{t("talk.loading")}</p>
        ) : shown.length === 0 ? (
          <p className="tiny">{p.filter === "all" ? t(p.tab === "lesson" ? "talk.noQuestions" : "talk.noPosts") : t("talk.noneHere")}</p>
        ) : (
          <div className="post-grid">
            {shown.map((x) => (
              <PostCard key={x.id} post={x} school={p.school} sending={p.sending === `reply-${x.id}`} onReply={(body) => p.onReply(x, body)} onReport={() => p.onReport(x)} />
            ))}
          </div>
        )}
      </TabPanel>
    </div>
  );
}

const REASONS: { key: ReportReason; label: "report.offTopic" | "report.rude" | "report.private" | "report.other" }[] = [
  { key: "off_topic", label: "report.offTopic" },
  { key: "rude", label: "report.rude" },
  { key: "unsafe", label: "report.private" },
  { key: "other", label: "report.other" },
];

/** S9s: why, an optional note, then the teachers decide. */
export function ReportSheet({ sending, onSend, onCancel }: { sending: boolean; onSend: (reason: ReportReason, note: string) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState<ReportReason>("off_topic");
  const [note, setNote] = useState("");
  return (
    <form
      className="col"
      style={{ gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        onSend(reason, note.trim());
      }}
    >
      <h2 className="h2" id="report-title">
        {t("report.post")}
      </h2>
      <p className="sub">{t("report.sub")}</p>
      <fieldset className="col" style={{ border: "none", padding: 0, margin: 0, gap: 6 }}>
        <legend className="lbl" style={{ marginBottom: 8 }}>
          {t("report.why")}
        </legend>
        {REASONS.map((r) => (
          <Radio key={r.key} name="report-reason" checked={reason === r.key} onChange={() => setReason(r.key)} label={t(r.label)} />
        ))}
      </fieldset>
      <Field id="report-note" label={t("report.note")}>
        <textarea id="report-note" className="in" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" onClick={onCancel}>
          {t("talk.cancel")}
        </Btn>
        <Btn kind="primary" type="submit" disabled={sending}>
          {t("report.send")}
        </Btn>
      </div>
    </form>
  );
}

