/**
 * S8 Lesson (P1 S8, S8s): the unit's outline beside the lesson; the video
 * resumes where the school saved it, on any device; Overview, Transcript, My
 * notes, Files and Questions; Mark done counts for progress, never for money
 * (D46). Locked: when it opens. Prerequisite: finish another lesson first.
 * Can't play: try again, or read the transcript.
 *
 * The learner's rows of a course they hold (LA1), and its media (LA3).
 */
import { Suspense, lazy, useEffect, useRef, useState } from "react";

import { Catch } from "../../../app/Catch.tsx";
import { MdBlocks, mdSections } from "../../../components/Md.tsx";
import { TabPanel, Tabs } from "../../../components/Tabs.tsx";
import { Btn, Chip, Field, Icon, IconBtn, Mono, Note } from "../../../components/ui.tsx";
import type { LessonNote, LessonView, Post, School } from "../../../data/port.ts";
import { dayOf, dayTimeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { PostCard } from "./Discussion.tsx";
import type { FilmHandle } from "./Film.tsx";

/**
 * A film on YouTube or Vimeo, in that player's own frame: nothing of theirs is loaded before play is pressed. The page
 * may frame only the players the owner switched on in Studio; a browser that refuses one says so, and so does the page.
 */
const EMBED_KEPT_S = 15;
export function Embed({ src, title, onFailed, onTime }: { src: string; title: string; onFailed: () => void; onTime?: (seconds: number) => void }) {
  const failed = useRef(onFailed);
  failed.current = onFailed;
  const time = useRef(onTime);
  time.current = onTime;
  // The other site tells no place in its film: the time it is open in front of the learner is what counts, kept every
  // quarter of a minute. A page in the background counts none.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") time.current?.(EMBED_KEPT_S);
    }, EMBED_KEPT_S * 1000);
    return () => clearInterval(timer);
  }, []);
  const url = new URL(src);
  const { origin } = url;
  url.searchParams.set("autoplay", "1");
  useEffect(() => {
    const refused = (e: SecurityPolicyViolationEvent) => {
      if (e.effectiveDirective === "frame-src" && e.blockedURI.startsWith(origin)) failed.current();
    };
    document.addEventListener("securitypolicyviolation", refused);
    return () => document.removeEventListener("securitypolicyviolation", refused);
  }, [origin]);
  return (
    <iframe
      className="player"
      src={url.href}
      title={title}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowFullScreen
      // YouTube plays only where it is told which site frames it.
      referrerPolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
    />
  );
}

/** The player and Video.js come only when a film is played. */
const Film = lazy(() => import("./Film.tsx"));

export type LessonTab = "overview" | "transcript" | "notes" | "files" | "questions";

/** 402 → "6:42"; an hour or more → "1:02:05". */
export const clock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${String(h)}:${String(m).padStart(2, "0")}:${ss}` : `${String(m)}:${ss}`;
};

export interface LessonProps {
  school: School;
  lesson: LessonView;
  tab: LessonTab;
  /** null while they load; the tab says so. */
  notes: LessonNote[] | null;
  questions: Post[] | null;
  /** Which write is on its way: "done", "note", "ask". */
  sending: string | null;
  /** Start in the can't-play state (the gallery's S8s). */
  failed?: boolean;
  onTab: (tab: LessonTab) => void;
  onOpen: (lessonId: string) => void;
  onPosition: (seconds: number) => void;
  /** So many seconds more with a film another site plays. */
  onTime: (seconds: number) => void;
  onMarkDone: (done: boolean) => void;
  onAddNote: (atSecond: number | null, body: string) => void;
  onEditNote: (id: string, body: string) => void;
  onDeleteNote: (id: string) => void;
  onAsk: (body: string) => void;
  onReply: (post: Post, body: string) => void;
  onReport: (post: Post) => void;
}

export default function Lesson(p: LessonProps) {
  const { t, locale } = useI18n();
  const { lesson, school } = p;
  const [at, setAt] = useState(lesson.position);
  const [failed, setFailed] = useState(p.failed === true);
  const [playing, setPlaying] = useState(false);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [ask, setAsk] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const film = useRef<FilmHandle | null>(null);
  const saved = useRef(lesson.position);
  useEffect(() => {
    setAt(lesson.position);
    saved.current = lesson.position;
    setFailed(p.failed === true);
    setPlaying(false);
  }, [lesson.id]);
  const keep = (seconds: number, now = false) => {
    setAt(seconds);
    // The school keeps the place every 15 seconds of watching, and on pause.
    if (now || Math.abs(seconds - saved.current) >= 15) {
      saved.current = seconds;
      p.onPosition(seconds);
    }
  };
  const unit = lesson.module.title.split(" · ")[0] ?? lesson.module.title;
  const length = lesson.video?.seconds ?? null;

  const outline = (
    <nav aria-label={t("lesson.outline")} className="card pad-s col lesson-side">
      <b className="lesson-unit">{lesson.module.title}</b>
      {lesson.steps.map((s) => {
        const icon = s.state === "done" ? "circle-check" : s.state === "now" ? "circle-play" : s.state === "locked" ? "lock" : "circle-dot";
        const inner = (
          <>
            <Icon name={icon} size={16} />
            <span className="grow">{s.title}</span>
            {s.state === "locked" && s.opensAt !== null ? (
              <span className="tiny">
                <Mono>{dayOf(locale, zonedDay(s.opensAt, school.zone))}</Mono>
              </span>
            ) : null}
          </>
        );
        return s.state === "locked" ? (
          <span key={s.id} className="step" data-state="locked">
            {inner}
            <span className="vh">{t("lesson.lockedStep")}</span>
          </span>
        ) : (
          <a
            key={s.id}
            href={`#lesson-${s.id}`}
            className="step"
            data-state={s.state}
            aria-current={s.state === "now" ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              if (s.state !== "now") p.onOpen(s.id);
            }}
          >
            {inner}
            {s.state === "done" ? <span className="vh">{t("lesson.doneStep")}</span> : null}
          </a>
        );
      })}
      {lesson.nextLocked !== null ? (
        <span className="step" data-state="locked">
          <Icon name="lock" size={16} />
          <span className="grow">{lesson.nextLocked.module}</span>
          <span className="tiny">
            <Mono>{dayOf(locale, zonedDay(lesson.nextLocked.opensAt, school.zone))}</Mono>
          </span>
          <span className="vh">{t("lesson.lockedStep")}</span>
        </span>
      ) : null}
    </nav>
  );

  const player =
    lesson.video === null ? null : failed ? (
      <div className="col" style={{ gap: 10 }}>
        <Note tone="t-warn" icon="triangle-alert" alert>
          {t("lesson.cantPlay")}
        </Note>
        <div className="row">
          <Btn small icon="refresh-cw" onClick={() => setFailed(false)}>
            {t("lesson.tryAgain")}
          </Btn>
          <Btn small kind="quiet" onClick={() => p.onTab("transcript")}>
            {t("lesson.tab.transcript")}
          </Btn>
        </div>
      </div>
    ) : lesson.video.film !== null && playing ? (
      <Catch key={lesson.id} instead={null} onCaught={() => setFailed(true)}>
        <Suspense fallback={<div className="player" aria-busy="true" />}>
          <Film
            key={lesson.id}
            film={lesson.video.film}
            title={lesson.title}
            startAt={at}
            handle={film}
            onTime={setAt}
            onKeep={(seconds) => keep(seconds, true)}
            onFailed={() => setFailed(true)}
          />
        </Suspense>
      </Catch>
    ) : lesson.video.embed !== null && playing ? (
      <Embed src={lesson.video.embed} title={lesson.title} onFailed={() => setFailed(true)} onTime={p.onTime} />
    ) : lesson.video.url !== null && playing ? (
      <video
        ref={video}
        className="player"
        src={lesson.video.url}
        controls
        autoPlay
        preload="metadata"
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = at;
        }}
        onTimeUpdate={(e) => keep(Math.floor(e.currentTarget.currentTime))}
        onPause={(e) => keep(Math.floor(e.currentTarget.currentTime), true)}
        onEnded={(e) => keep(Math.floor(e.currentTarget.duration), true)}
        onError={() => setFailed(true)}
      >
        {lesson.transcript !== null && lesson.video.captions !== null ? <track kind="captions" src={lesson.transcript} srcLang={lesson.video.captions} label={lesson.video.captions} default /> : null}
      </video>
    ) : (
      <div className="player">
        <button
          type="button"
          className="play"
          aria-label={at > 0 ? t("lesson.playAt", { at: clock(at) }) : t("lesson.play")}
          onClick={() => (lesson.video?.url === null && lesson.video.film === null && lesson.video.embed === null ? setFailed(true) : setPlaying(true))}
        >
          <Icon name="play" size={28} />
        </button>
        <div className="player-bar" aria-hidden="true">
          <span className="m">
            {clock(at)}
            {length !== null ? ` / ${clock(length)}` : ""}
          </span>
          <span className="track">
            <span style={{ width: `${length === null || length === 0 ? 0 : Math.min(100, (at / length) * 100)}%` }} />
          </span>
          {lesson.video.captions !== null ? (
            <>
              <Icon name="captions" size={18} />
              <span>CC</span>
            </>
          ) : null}
          <Icon name="settings" size={17} />
        </div>
      </div>
    );

  const tabs = [
    { key: "overview" as const, label: t("lesson.tab.overview") },
    { key: "transcript" as const, label: t("lesson.tab.transcript") },
    { key: "notes" as const, label: t("lesson.tab.notes") },
    { key: "files" as const, label: t("lesson.tab.files") },
    { key: "questions" as const, label: t("lesson.tab.questions") },
  ];
  const sections = mdSections(lesson.body);
  const panel = (() => {
    switch (p.tab) {
      case "overview":
        return sections.length === 0 ? (
          <p className="tiny">{t("lesson.noText")}</p>
        ) : (
          sections.map((s, i) => (
            <section key={i} className="col" style={{ gap: 8 }}>
              {s.title !== null ? <h2 className="h3">{s.title}</h2> : null}
              <MdBlocks section={s} />
            </section>
          ))
        );
      case "transcript":
        return lesson.transcript === null ? (
          <p className="tiny">{t("lesson.noTranscript")}</p>
        ) : (
          <a href={lesson.transcript} target="_blank" rel="noopener noreferrer">
            {t("lesson.openTranscript")}
          </a>
        );
      case "files":
        return lesson.files.length === 0 ? (
          <p className="tiny">{t("lesson.noFiles")}</p>
        ) : (
          <ul className="col" style={{ gap: 6 }}>
            {lesson.files.map((f) => (
              <li key={f.name} className="row card pad-s">
                <Icon name="file-text" size={16} />
                {f.url === null ? (
                  <span className="grow">{f.name}</span>
                ) : (
                  <a className="grow" href={f.url} target="_blank" rel="noopener noreferrer" download>
                    {f.name}
                  </a>
                )}
              </li>
            ))}
          </ul>
        );
      case "questions":
        return (
          <>
            {p.questions === null ? (
              <p className="tiny">{t("talk.loading")}</p>
            ) : p.questions.length === 0 ? (
              <p className="tiny">{t("lesson.noQuestions")}</p>
            ) : (
              p.questions.map((q) => <PostCard key={q.id} post={q} school={school} lessonLine={false} sending={p.sending === `reply-${q.id}`} onReply={(body) => p.onReply(q, body)} onReport={() => p.onReport(q)} />)
            )}
            <form
              className="col"
              style={{ gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (ask.trim() === "") return;
                p.onAsk(ask.trim());
                setAsk("");
              }}
            >
              <Field id="ask-lesson" label={t("lesson.askHere")}>
                <textarea id="ask-lesson" className="in" value={ask} onChange={(e) => setAsk(e.target.value)} />
              </Field>
              <div className="row" style={{ justifyContent: "flex-end" }}>
                <Btn type="submit" kind="primary" small icon="send" disabled={p.sending === "ask" || ask.trim() === ""}>
                  {t("talk.ask")}
                </Btn>
              </div>
            </form>
          </>
        );
      case "notes":
        return (
          <>
            {p.notes === null ? <p className="tiny">{t("talk.loading")}</p> : null}
            {(p.notes ?? []).map((n) =>
              editing?.id === n.id ? (
                <form
                  key={n.id}
                  className="card pad-s col"
                  style={{ gap: 8 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editing.body.trim() === "") return;
                    p.onEditNote(n.id, editing.body.trim());
                    setEditing(null);
                  }}
                >
                  <Field id={`note-${n.id}`} label={n.atSecond === null ? t("lesson.noteEdit") : t("lesson.noteAt", { at: clock(n.atSecond) })}>
                    <textarea id={`note-${n.id}`} className="in" value={editing.body} onChange={(e) => setEditing({ id: n.id, body: e.target.value })} />
                  </Field>
                  <div className="row">
                    <Btn small kind="danger" icon="trash-2" onClick={() => (setEditing(null), p.onDeleteNote(n.id))}>
                      {t("lesson.noteDelete")}
                    </Btn>
                    <span className="grow" />
                    <Btn small kind="quiet" onClick={() => setEditing(null)}>
                      {t("talk.cancel")}
                    </Btn>
                    <Btn small kind="primary" type="submit">
                      {t("talk.save")}
                    </Btn>
                  </div>
                </form>
              ) : (
                <div key={n.id} className="row card pad-s note-row">
                  {n.atSecond !== null ? (
                    <a
                      href={`#t-${String(n.atSecond)}`}
                      className="m"
                      aria-label={t("lesson.jumpTo", { at: clock(n.atSecond) })}
                      onClick={(e) => {
                        e.preventDefault();
                        if (film.current !== null) film.current.seek(n.atSecond!);
                        else if (video.current !== null) video.current.currentTime = n.atSecond!;
                        else setAt(n.atSecond!);
                      }}
                    >
                      {clock(n.atSecond)}
                    </a>
                  ) : null}
                  <span className="grow">{n.body}</span>
                  <IconBtn icon="pencil" kind="quiet" label={t("lesson.noteEdit")} onClick={() => setEditing({ id: n.id, body: n.body })} />
                </div>
              ),
            )}
            <form
              className="col"
              style={{ gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (note.trim() === "") return;
                p.onAddNote(lesson.video === null ? null : at, note.trim());
                setNote("");
              }}
            >
              <Field id="note-new" label={lesson.video === null ? t("lesson.noteNew") : t("lesson.noteAt", { at: clock(at) })}>
                <textarea id="note-new" className="in" placeholder={t("lesson.notePlaceholder")} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <div className="row" style={{ justifyContent: "flex-end" }}>
                <Btn type="submit" small disabled={p.sending === "note" || note.trim() === ""}>
                  {t("lesson.noteSave")}
                </Btn>
              </div>
            </form>
          </>
        );
    }
  })();

  const locked =
    lesson.opensAt !== null ? (
      <div className="card pad col" style={{ gap: 12 }}>
        <div className="lock lock-lg">
          <Icon name="lock" size={18} />
          <span>
            {t("lesson.opens")} <Mono>{dayTimeOf(locale, lesson.opensAt, school.zone)}</Mono>
          </span>
        </div>
      </div>
    ) : lesson.needs !== null ? (
      <div className="card pad col" style={{ gap: 12 }}>
        <div className="lock lock-lg">
          <Icon name="lock" size={18} />
          <span>
            {t("lesson.needs", { title: lesson.needs.title })}
          </span>
        </div>
        <div>
          <Btn small onClick={() => p.onOpen(lesson.needs!.id)}>
            {t("lesson.goToIt")}
          </Btn>
        </div>
      </div>
    ) : null;

  const body = (
    <div className="col lesson-main">
      <p className="tiny">
        {lesson.courseTitle} · {unit}
      </p>
      <h1 className="h1">{lesson.title}</h1>
      {locked ?? (
        <>
          {player}
          {lesson.video !== null && at > 0 && !failed ? <p className="tiny">{t("lesson.resumeAt", { at: clock(at) })}</p> : null}
          <Tabs id="lesson-tabs" label={t("lesson.tabs")} items={tabs} selected={p.tab} onSelect={p.onTab} />
          <TabPanel id="lesson-tabs" selected={p.tab}>
            {panel}
          </TabPanel>
          <div className="row wrap lesson-foot">
            {lesson.previousId !== null ? (
              <Btn icon="arrow-left" onClick={() => p.onOpen(lesson.previousId!)}>
                {t("lesson.previous")}
              </Btn>
            ) : null}
            <span className="grow" />
            {lesson.done ? (
              <>
                <Chip tone="t-pos" icon="circle-check">
                  {t("lesson.done")}
                </Chip>
                {lesson.ticked ? (
                  <Btn small kind="quiet" disabled={p.sending === "done"} onClick={() => p.onMarkDone(false)}>
                    {t("lesson.undo")}
                  </Btn>
                ) : null}
                {lesson.nextId !== null ? (
                  <Btn kind="primary" icon="arrow-right" onClick={() => p.onOpen(lesson.nextId!)}>
                    {t("lesson.next")}
                  </Btn>
                ) : null}
              </>
            ) : (
              lesson.finish !== "tick" ? (
                <span className="tiny">{t(lesson.finish === "check" ? "lesson.byCheck" : lesson.lacksLength ? "lesson.noLength" : "lesson.byWatching")}</span>
              ) : (
              <>
                <span className="tiny">{t("lesson.counts")}</span>
                <Btn kind="primary" icon="check" disabled={p.sending === "done"} onClick={() => p.onMarkDone(true)}>
                  {t("lesson.markDone")}
                </Btn>
              </>
              )
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="lesson-grid">
      {outline}
      {body}
    </div>
  );
}
