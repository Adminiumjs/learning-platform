/**
 * Slice 4's views, each with its own reads: S8 Lesson (`lesson/<id>`), S9
 * Discussion (`class`), S10 Study rooms (`rooms`), S19 Messages (`messages`),
 * and S9s, the report sheet the three talk screens share.
 */
import { type ReactNode, useRef, useState } from "react";

import { CantReach, Loading, NotFound } from "../components/States.tsx";
import type { Catalogue, CourseKind } from "../data/catalogue.ts";
import type { Holding, LearnerPort, LessonView, Me, Post, ReportReason, School } from "../data/port.ts";
import Discussion, { ReportSheet, type TalkFilter, type TalkTab } from "../screens/customer/talk/Discussion.tsx";
import Lesson, { type LessonTab } from "../screens/customer/talk/Lesson.tsx";
import Messages from "../screens/customer/talk/Messages.tsx";
import Rooms from "../screens/customer/talk/Rooms.tsx";
import { app, go } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";
import { offered } from "./screens.ts";

const ready = <T,>(a: { status: string; value?: T }): T | null => (a.status === "ready" ? (a.value ?? null) : null);
const failed = () => app.set({ toast: "talk.notSent" });

/** S9s as a dialog: one post at a time. */
function useReport(port: LearnerPort) {
  const [post, setPost] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const sheet =
    post === null ? null : (
      <div className="dlg-back" onClick={(e) => e.target === e.currentTarget && setPost(null)}>
        <div className="dlg pad report-dlg" role="dialog" aria-modal="true" aria-labelledby="report-title">
          <ReportSheet
            sending={sending}
            onCancel={() => setPost(null)}
            onSend={(reason: ReportReason, note: string) => {
              setSending(true);
              port
                .report(post, reason, note)
                .then(() => {
                  setPost(null);
                  app.set({ toast: "report.sent" });
                }, failed)
                .finally(() => setSending(false));
            }}
          />
        </div>
      </div>
    );
  return { sheet, open: (postId: string) => setPost(postId) };
}

/**
 * S8. A visitor on an open course (S2c) reads the lesson with no sign-in: nothing of theirs is kept, so their notes,
 * questions and ticks ask them to sign in first ("Sign in only if you want your progress kept").
 */
export function LessonRoute({ port, school, lessonId, visitor = false, closed }: { port: LearnerPort; school: School; lessonId: string; visitor?: boolean; /** What a visitor is shown where the lesson isn't open to them. */ closed?: ReactNode }) {
  const [tab, setTab] = useState<LessonTab>("notes");
  const [tick, setTick] = useState(0);
  const [sending, setSending] = useState<string | null>(null);
  const lesson = useAsync(() => port.lesson(lessonId), [port, lessonId, tick]);
  const notes = useAsync(async () => (visitor ? [] : port.notes(lessonId)), [port, lessonId, tick, visitor]);
  const read = ready(lesson);
  // Watched enough while the film still plays: the page says so, and what it opened, without touching the player.
  const [after, setAfter] = useState<LessonView | null>(null);
  const asked = useRef<string | null>(null);
  const nowDone = (finished: boolean) => {
    if (!finished || read?.done !== false || asked.current === lessonId) return;
    asked.current = lessonId;
    port.lesson(lessonId).then(setAfter, () => (asked.current = null));
  };
  const l = read !== null && after !== null && after.id === read.id && !read.done ? { ...read, done: after.done, steps: after.steps, nextLocked: after.nextLocked, nextId: after.nextId } : read;
  const questions = useAsync(async () => (l === null || tab !== "questions" ? null : visitor ? [] : (await port.posts(l.courseId, "lesson")).filter((p) => p.lessonId === lessonId)), [port, l?.courseId, lessonId, tab, tick, visitor]);
  const report = useReport(port);
  if (lesson.status === "error" || lesson.status === "waiting") return closed ?? <NotFound onCourses={() => go("learning")} />;
  if (l === null) return <Loading />;
  const write = (key: string, run: Promise<unknown>, toast?: string) => {
    if (visitor) {
      go("signin");
      return;
    }
    setSending(key);
    run
      .then(() => {
        setTick((n) => n + 1);
        if (toast !== undefined) app.set({ toast });
      }, failed)
      .finally(() => setSending(null));
  };
  return (
    <>
      <Lesson
        school={school}
        lesson={l}
        tab={tab}
        notes={ready(notes)}
        questions={ready(questions)}
        sending={sending}
        onTab={setTab}
        onOpen={(id) => go("lesson", id)}
        onPosition={(s) => (visitor ? undefined : void port.savePosition(lessonId, s).then(nowDone, () => undefined))}
        onTime={(s) => (visitor ? undefined : void port.addTime(lessonId, s).then(nowDone, () => undefined))}
        onMarkDone={(done) => write("done", visitor ? Promise.resolve() : port.markDone(lessonId, done))}
        onAddNote={(at, body) => write("note", visitor ? Promise.resolve() : port.addNote(lessonId, at, body))}
        onEditNote={(id, body) => write("note", visitor ? Promise.resolve() : port.editNote(id, body))}
        onDeleteNote={(id) => write("note", visitor ? Promise.resolve() : port.deleteNote(id))}
        onAsk={(body) => write("ask", visitor ? Promise.resolve() : port.ask(l.courseId, lessonId, body), "talk.asked")}
        onReply={(post, body) => write(`reply-${post.id}`, visitor ? Promise.resolve() : port.reply(post.id, body), "talk.replied")}
        onReport={(post: Post) => report.open(post.id)}
      />
      {report.sheet}
    </>
  );
}

/** The courses a learner talks in: those with a class first (S9 opens on the class's course). */
function talkCourses(cat: Catalogue, holdings: readonly Holding[]) {
  const held = holdings.filter((h) => h.state !== "ended").map((h) => cat.courses.find((c) => c.id === h.courseId)).filter((c) => c !== undefined);
  const classed = (k: CourseKind) => (k === "recorded" ? 1 : 0);
  return [...new Map(held.map((c) => [c.id, c])).values()].sort((a, b) => classed(a.kind) - classed(b.kind)).map((c) => ({ id: c.id, title: c.title }));
}

export function ClassRoute({ port, school, cat, holdings }: { port: LearnerPort; school: School; cat: Catalogue; holdings: readonly Holding[] }) {
  const courses = talkCourses(cat, holdings);
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<TalkTab>("lesson");
  const [filter, setFilter] = useState<TalkFilter>("all");
  const [tick, setTick] = useState(0);
  const [sending, setSending] = useState<string | null>(null);
  const courseId = picked ?? courses[0]?.id ?? null;
  const posts = useAsync(async () => (courseId === null ? [] : port.posts(courseId, tab)), [port, courseId, tab, tick]);
  const outline = useAsync(async () => (courseId === null ? [] : port.outline(courseId)), [port, courseId]);
  const report = useReport(port);
  if (posts.status === "error") return <CantReach school={school.name} onRetry={posts.reload} />;
  const write = (key: string, run: Promise<unknown>, toast: string) => {
    setSending(key);
    run
      .then(() => {
        setTick((n) => n + 1);
        app.set({ toast });
      }, failed)
      .finally(() => setSending(null));
  };
  return (
    <>
      <Discussion
        school={school}
        courses={courses}
        courseId={courseId ?? ""}
        tab={tab}
        filter={filter}
        posts={ready(posts)}
        lessons={(ready(outline) ?? []).flatMap((m) => m.lessons.map((l) => ({ id: l.id, title: `${m.title.split(" · ")[0] ?? m.title} · ${l.title}` })))}
        sending={sending}
        onCourse={setPicked}
        onTab={setTab}
        onFilter={setFilter}
        onAsk={(lessonId, body) => courseId !== null && write("ask", port.ask(courseId, lessonId, body), "talk.asked")}
        onReply={(post, body) => write(`reply-${post.id}`, port.reply(post.id, body), "talk.replied")}
        onReport={(post) => report.open(post.id)}
        onRooms={offered("rooms", port.source) ? () => go("rooms") : undefined}
      />
      {report.sheet}
    </>
  );
}

export function RoomsRoute({ port, school }: { port: LearnerPort; school: School }) {
  const [tick, setTick] = useState(0);
  const [sending, setSending] = useState<string | null>(null);
  const rooms = useAsync(() => port.rooms(), [port, tick]);
  const report = useReport(port);
  const r = ready(rooms);
  if (rooms.status === "error") return <CantReach school={school.name} onRetry={rooms.reload} />;
  if (r === null) return <Loading />;
  return (
    <>
      <Rooms
        school={school}
        rooms={r}
        sending={sending}
        onPost={(roomId, body) => {
          setSending(`room-${roomId}`);
          port
            .postToRoom(roomId, body)
            .then(() => setTick((n) => n + 1), failed)
            .finally(() => setSending(null));
        }}
        onReport={(_room, postId) => report.open(postId)}
        onQuestions={offered("class", port.source) ? () => go("class") : undefined}
      />
      {report.sheet}
    </>
  );
}

export function MessagesRoute({ port, school, me }: { port: LearnerPort; school: School; me: Me }) {
  const [tick, setTick] = useState(0);
  const [sending, setSending] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const list = useAsync(() => port.conversations(), [port, tick]);
  const guardian = useAsync(async () => (me.minor === true ? port.guardian() : null), [port, me]);
  const c = ready(list);
  if (list.status === "error") return <CantReach school={school.name} onRetry={list.reload} />;
  if (c === null) return <Loading />;
  return (
    <Messages
      school={school}
      conversations={c}
      selected={selected}
      now={new Date(port.now()).toISOString()}
      guardian={ready(guardian)?.name ?? null}
      sending={sending}
      writing={writing}
      onSelect={setSelected}
      onWrite={setWriting}
      onSend={(id, body) => {
        setSending(`msg-${id}`);
        port
          .sendMessage(id, body)
          .then(() => setTick((n) => n + 1), failed)
          .finally(() => setSending(null));
      }}
      onStart={(subject, body) => {
        setSending("start");
        port
          .startConversation(subject, null, body)
          .then((id) => {
            setWriting(false);
            setSelected(id);
            setTick((n) => n + 1);
            app.set({ toast: "messages.sent" });
          }, failed)
          .finally(() => setSending(null));
      }}
    />
  );
}
