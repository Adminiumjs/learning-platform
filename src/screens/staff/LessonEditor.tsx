/**
 * E4 Lesson editor (teachers, open-teaching instructors, the head, the owner; comp P3 E4 (+1024),
 * `designs/plan-92/build/p3.mjs:54–61`), at `lesson-editor/<lesson>`. The title; the video (an upload through the staff
 * session, LA33, or a YouTube / Vimeo link kept as the player's own embed, LA3); the text in Markdown with a preview of
 * what the lesson page draws, sanitised on save (D47); files and WebVTT captions (LA14); and what the lesson is: plain,
 * an assignment, a peer review (T18's `PeerSettings`) or a quiz (its settings, E5). The rule is `lib/lesson.ts`.
 * Map: `workplan/92-t15a/4-lesson.md`.
 */
import { useEffect, useId, useRef, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { MdBlocks, mdSections } from "../../components/Md.tsx";
import { useI18n, type T } from "../../i18n/index.tsx";
import { sanitiseMarkdown } from "../../lib/course-io/sanitise.ts";
import { awaitsReopen } from "../../lib/courses.ts";
import { finishOf, minutesOf } from "../../lib/finish.ts";
import { ACCEPT, assignmentOf, isVtt, kindLocked, kindOf, lessonKindColumn, newAssignment, onVideoService, placeOf, videoLink, type LessonKind } from "../../lib/lesson.ts";
import { instantOfWall, wallIn } from "../../staff/format.ts";
import { Page } from "../../staff/Frame.tsx";
import { Btn, Card, Chip, Dialog, Failed, Field, IconBtn, Loading, Mono, Note } from "../../staff/parts.tsx";
import { Check, Radio } from "../../staff/picks.tsx";
import { FilmRefused, type FilmState, type Row, type StaffPort } from "../../staff/port.ts";
import { goStaff, say, useStaff } from "../../staff/state.ts";
import { loadPeer, PeerSettings, type PeerData } from "./Peer.tsx";

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";

export interface LessonData {
  lesson: Row;
  course: Row | null;
  module: Row | null;
  siblings: Row[];
  media: Row[];
  assignment: Row | null;
  /** Work handed in and quiz attempts on its assignment (none for a role that reads none). */
  submissions: Row[];
  attempts: Row[];
  settings: Row | null;
}

export async function loadLesson(port: StaffPort, lessonId: unknown): Promise<LessonData> {
  const me = port.me();
  const read = (ref: string) => (me.can(ref, "read") ? port.rows(ref) : Promise.resolve([] as Row[]));
  const [lessons, courses, modules, media, assignments, submissions, attempts, settings] = await Promise.all(
    ["lessons", "courses", "modules", "lesson_media", "assignments", "submissions", "attempts", "settings"].map(read),
  );
  const lesson = lessons!.find((l) => same(l["id"], lessonId));
  if (lesson === undefined) throw new Error(`no lesson ${str(lessonId)}`);
  const assignment = assignmentOf(assignments!, lesson);
  return {
    lesson,
    course: courses!.find((c) => same(c["id"], lesson["course_id"])) ?? null,
    module: modules!.find((m) => same(m["id"], lesson["module_id"])) ?? null,
    siblings: lessons!.filter((l) => same(l["course_id"], lesson["course_id"])),
    media: media!.filter((m) => same(m["lesson_id"], lesson["id"])).sort((a, b) => Number(a["position"] ?? 0) - Number(b["position"] ?? 0)),
    assignment,
    submissions: assignment === null ? [] : submissions!.filter((s) => same(s["assignment_id"], assignment["id"])),
    attempts: assignment === null ? [] : attempts!.filter((a) => same(a["assignment_id"], assignment["id"])),
    settings: settings![0] ?? null,
  };
}

/** A length as typed, in whole minutes: null for none, and a refusal for anything else. */
export function readMinutes(typed: string, t: T): number | null {
  const text = typed.trim();
  if (text === "") return null;
  const n = Number(text);
  if (!Number.isInteger(n) || n < 0 || n > 1440) throw new Error(t("e4.minutesWrong"));
  return n;
}

/** Save the title, the text and the length, the text sanitised first (D47); answers what was taken out. */
export async function saveLesson(port: StaffPort, d: LessonData, title: string, body: string, minutes: number | null = num(d.lesson["minutes"])): Promise<{ row: Row; removed: number }> {
  const name = title.trim();
  if (name === "") throw new Error("A lesson needs a title.");
  const clean = sanitiseMarkdown(body);
  const row = await port.update("lessons", d.lesson["id"], { title: name.slice(0, 140), body: clean.text === "" ? null : clean.text, minutes });
  return { row, removed: clean.removed.html + clean.removed.links + clean.removed.images };
}

/** A film's length, known from the file or from the video service, kept as its lesson's: what "watched" is counted by. */
async function keepLength(port: StaffPort, lesson: Row, seconds: number | null, another = false): Promise<void> {
  const known = seconds !== null && Number.isFinite(seconds) && seconds > 0;
  // Another film whose length nobody knows yet: the one before it says nothing about this one.
  if (!known && !another) return;
  const minutes = known ? minutesOf(seconds) : null;
  if (num(lesson["minutes"]) !== minutes && port.me().can("lessons", "update")) await port.update("lessons", lesson["id"], { minutes }).catch(() => undefined);
}

/** How long a film is, in seconds, as this browser reads it from the file; null for one it can't play. */
export function filmSeconds(file: Blob): Promise<number | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (seconds: number | null) => {
      clearTimeout(late);
      URL.revokeObjectURL(url);
      resolve(seconds !== null && Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : null);
    };
    const late = setTimeout(() => done(null), 10_000);
    video.preload = "metadata";
    video.onloadedmetadata = () => done(video.duration);
    video.onerror = () => done(null);
    video.src = url;
  });
}

const nextPosition = (d: LessonData) => d.media.reduce((m, x) => Math.max(m, Number(x["position"] ?? 0)), 0) + 1;

/** One video per lesson: a new one takes the old one's place. */
async function dropVideo(port: StaffPort, d: LessonData): Promise<void> {
  for (const m of d.media) if (m["kind"] === "video" || m["kind"] === "video_link") await port.remove("lesson_media", m["id"]);
}

/** A YouTube or Vimeo link as its player's embed (LA3); any other link is refused. */
export async function addVideoLink(port: StaffPort, d: LessonData, input: string, t: T): Promise<Row> {
  const link = videoLink(input);
  if (link === null) throw new Error(t("e4.linkRefused"));
  await dropVideo(port, d);
  const row = await port.create("lesson_media", { lesson_id: d.lesson["id"], course_id: d.lesson["course_id"], kind: "video_link", link: link.embed, position: nextPosition(d) });
  await syncKind(port, d, [...d.media.filter((m) => m["kind"] !== "video" && m["kind"] !== "video_link"), row]);
  await keepLength(port, d.lesson, null, true);
  return row;
}

/** A film, a file or captions through the staff session (LA33), then its row. Captions must be WebVTT (LA14). */
export async function uploadMedia(port: StaffPort, d: LessonData, file: Blob, filename: string, kind: "video" | "file" | "captions", t: T, language = "en"): Promise<Row> {
  if (kind === "captions" && !isVtt(await file.slice(0, 16).text())) throw new Error(t("e4.notVtt"));
  if (kind === "video") return uploadVideo(port, d, file, filename, t);
  const ref = await port.upload(file, { table: "lesson_media", column: "file", filename });
  const row = await port.create("lesson_media", {
    lesson_id: d.lesson["id"],
    course_id: d.lesson["course_id"],
    kind,
    file: ref,
    position: nextPosition(d),
    ...(kind === "captions" ? { captions_language: language } : {}),
  });
  return row;
}

/**
 * The lesson's film: to the school's video service where the install has one, else kept as a file. Its row is made
 * first, since the service takes a film for one row; the film it replaces goes only once the new one is in.
 */
async function uploadVideo(port: StaffPort, d: LessonData, file: Blob, filename: string, t: T): Promise<Row> {
  const seconds = await filmSeconds(file);
  const made = await port.create("lesson_media", { lesson_id: d.lesson["id"], course_id: d.lesson["course_id"], kind: "video", position: nextPosition(d) });
  let row: Row;
  try {
    const target = { table: "lesson_media", column: "file", recordId: made["id"] };
    const ref = (await port.film(file, { ...target, title: str(d.lesson["title"]) || filename })) ?? (await port.upload(file, { ...target, filename }));
    row = await port.update("lesson_media", made["id"], { file: ref, ...(seconds === null ? {} : { seconds }) });
  } catch (error) {
    // A row with no film is no video: it goes, and the lesson keeps the one it had.
    await port.remove("lesson_media", made["id"]).catch(() => undefined);
    if (error instanceof FilmRefused) throw new Error(t(error.why === "hours" ? "e4.film.hours" : "e4.film.notSent"));
    throw error;
  }
  await dropVideo(port, d);
  await syncKind(port, d, [...d.media.filter((m) => m["kind"] !== "video" && m["kind"] !== "video_link"), row]);
  await keepLength(port, d.lesson, seconds, true);
  return row;
}

/** Where the lesson's film stands on the video service; its length is kept on its row once the service has told it. */
export async function readFilm(port: StaffPort, video: Row, lesson?: Row): Promise<FilmState | null> {
  if (!onVideoService(video["file"])) return null;
  const film = await port.filmState(str(video["file"]));
  if (film?.state === "ready" && film.seconds !== null && Number(video["seconds"]) !== film.seconds && port.me().can("lesson_media", "update")) {
    // A length not kept is asked again when the lesson is next opened: never an error on the page.
    await port.update("lesson_media", video["id"], { seconds: film.seconds }).catch(() => undefined);
  }
  if (film?.state === "ready" && lesson !== undefined) await keepLength(port, lesson, film.seconds);
  return film;
}

/** How often a film being prepared is asked about while its lesson is open. */
const FILM_ASK_MS = 10_000;

/** A film taken away leaves a lesson of text, which is finished as one. */
export async function removeMedia(port: StaffPort, d: LessonData, m: Row): Promise<void> {
  await port.remove("lesson_media", m["id"]);
  await syncKind(port, d, d.media.filter((x) => x !== m));
}

/** A plain lesson's kind column follows its media. */
async function syncKind(port: StaffPort, d: LessonData, media: Row[]): Promise<void> {
  const kind = kindOf(d.lesson, d.assignment);
  const col = lessonKindColumn(kind, media);
  if (col !== str(d.lesson["kind"])) await port.update("lessons", d.lesson["id"], { kind: col });
}

/** What the lesson is: its assignment made, changed or taken away, and the lesson's kind column; never once work is in. */
export async function setKind(port: StaffPort, d: LessonData, kind: LessonKind, t: T): Promise<Row | null> {
  if (kind === kindOf(d.lesson, d.assignment)) return d.assignment;
  if (kindLocked(d.assignment, d.submissions, d.attempts)) throw new Error(t("e4.kindLocked"));
  let assignment: Row | null = d.assignment;
  if (kind === "plain") {
    if (assignment !== null) await port.remove("assignments", assignment["id"]);
    assignment = null;
  } else if (assignment === null) assignment = await port.create("assignments", newAssignment(d.lesson, kind));
  else assignment = await port.update("assignments", assignment["id"], { kind, ...(kind === "peer" ? { peer_count: assignment["peer_count"] ?? 2 } : {}) });
  // Only a quiz has a check to pass.
  await port.update("lessons", d.lesson["id"], { kind: lessonKindColumn(kind, d.media), ...(kind === "quiz" ? {} : { needs_check: false }) });
  return assignment;
}

export interface WorkInput {
  instructions: string;
  /** The school's wall clock, `YYYY-MM-DDTHH:mm`, or empty. */
  due: string;
  points: string;
  late: boolean;
}

/** An assignment's brief, due moment, points and late hand-in. */
export async function saveWork(port: StaffPort, assignment: Row, v: WorkInput, zone: string, t: T): Promise<Row> {
  const due = v.due.trim() === "" ? null : instantOfWall(v.due, zone);
  if (v.due.trim() !== "" && due === null) throw new Error(t("e4.dueProblem"));
  const points = v.points.trim() === "" ? null : Number(v.points.replace(",", "."));
  if (points !== null && !(Number.isFinite(points) && points >= 0 && points <= 1000)) throw new Error(t("e4.pointsProblem"));
  return port.update("assignments", assignment["id"], { instructions: sanitiseMarkdown(v.instructions).text || null, due_at: due, points, late_allowed: v.late });
}

export default function LessonEditor({ port, preload, lessonId, link: startLink = false }: ScreenProps & { preload?: LessonData; lessonId?: string; link?: boolean }) {
  const { t } = useI18n();
  const id = useId();
  const rest = useStaff((s) => s.rest);
  const which = lessonId ?? rest;
  const [d, setD] = useState<LessonData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(str(preload?.lesson["title"]));
  const [body, setBody] = useState(str(preload?.lesson["body"]));
  const [minutes, setMinutes] = useState(str(preload?.lesson["minutes"]));
  const [busy, setBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(startLink);
  const [peer, setPeer] = useState<PeerData | null>(null);
  const files = { video: useRef<HTMLInputElement>(null), file: useRef<HTMLInputElement>(null), captions: useRef<HTMLInputElement>(null) };
  const me = port.me();
  const load = (fresh = false) => {
    setError(null);
    if (which === null) return;
    loadLesson(port, which)
      .then((x) => {
        setD(x);
        if (fresh || str(x.lesson["minutes"]) !== str(d?.lesson["minutes"])) setMinutes(str(x.lesson["minutes"]));
        if (fresh) {
          setTitle(str(x.lesson["title"]));
          setBody(str(x.lesson["body"]));
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load(true);
  }, [port, which]); // eslint-disable-line react-hooks/exhaustive-deps
  const kind = d === null ? "plain" : kindOf(d.lesson, d.assignment);
  useEffect(() => {
    if (kind === "peer" && peer === null && me.can("people", "read")) void loadPeer(port).then(setPeer);
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const video = d?.media.find((m) => m["kind"] === "video" || m["kind"] === "video_link") ?? null;
  const [film, setFilm] = useState<{ ref: string; at: FilmState | null } | null>(null);
  const filmRef = video !== null && onVideoService(video["file"]) ? str(video["file"]) : null;
  useEffect(() => {
    if (video === null || filmRef === null) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      readFilm(port, video, d?.lesson).then(
        (at) => {
          if (gone) return;
          setFilm({ ref: filmRef, at });
          if (at?.state === "ready" && at.seconds !== null && at.seconds > 0) setMinutes(String(minutesOf(at.seconds)));
          if (at !== null && (at.state === "waiting" || at.state === "processing")) timer = setTimeout(ask, FILM_ASK_MS);
        },
        () => {
          if (!gone) timer = setTimeout(ask, FILM_ASK_MS);
        },
      );
    };
    ask();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [port, filmRef]); // eslint-disable-line react-hooks/exhaustive-deps
  const filmAt = film !== null && film.ref === filmRef ? film.at : null;

  const heading = t("e4.title");
  if (which === null) return <Page title={heading}><Note>{t("e4.pick")}</Note></Page>;
  if (error !== null) return <Page title={heading}><Failed message={error} onRetry={() => load(true)} /></Page>;
  if (d === null) return <Page title={heading}><Loading /></Page>;

  // An instructor's published course is the school's to reopen first (D50, T19b A6).
  const held = awaitsReopen(me.role, d.course);
  const can = !held && me.can("lessons", "update");
  const canMedia = !held && me.can("lesson_media", "create");
  const canKind = !held && me.can("assignments", "create") && me.can("assignments", "delete");
  const locked = kindLocked(d.assignment, d.submissions, d.attempts);
  const place = placeOf(d.lesson, d.module, d.siblings);
  const act = (work: () => Promise<unknown>, done: string | ((r: unknown) => string)) => {
    setBusy(true);
    work()
      .then((r) => {
        say(typeof done === "string" ? done : done(r));
        load();
      })
      .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  const pickFile = (k: "video" | "file" | "captions") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f === undefined) return;
    act(() => uploadMedia(port, d, f, f.name, k, t, str(d.settings?.["language"]) || "en"), t(`e4.added.${k}`, { name: f.name }));
  };
  const extras = d.media.filter((m) => m !== video);
  const mediaName = (m: Row) => (m["kind"] === "video_link" ? str(m["link"]) : onVideoService(m["file"]) ? t("e4.kind.video") : str(m["file"]).replace(/^sample:/, "").split("/").pop() || t(`e4.kind.${str(m["kind"]) as "file"}`));

  const seconds = filmAt?.seconds ?? video?.["seconds"] ?? null;
  const filmWord = filmRef === null || film?.ref !== filmRef ? null : filmAt === null || filmAt.state === "deleted" ? t("e4.film.gone") : filmAt.state === "errored" ? t("e4.film.errored") : filmAt.state === "ready" ? null : t("e4.film.processing");

  const sections = mdSections(body);
  const editor = (
    <Card>
      <Field id={`${id}-t`} label={t("e4.lessonTitle")}>
        <input id={`${id}-t`} className="in" maxLength={140} value={title} disabled={!can} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="col" style={{ gap: 8 }}>
        <span className="lbl">{t("e4.video")}</span>
        {video !== null ? (
          <div className="row">
            <Chip icon={video["kind"] === "video_link" ? "link" : "circle-play"}>{video["kind"] === "video_link" ? t("e4.linked") : t("e4.uploaded")}</Chip>
            <span className="tiny grow" style={{ overflowWrap: "anywhere" }}>
              {mediaName(video)}
              {seconds !== null ? <> · <Mono>{`${Math.floor(Number(seconds) / 60)}:${String(Number(seconds) % 60).padStart(2, "0")}`}</Mono></> : null}
            </span>
            {canMedia ? <IconBtn icon="x" kind="quiet" className="btn btn-q btn-sm" label={t("e4.remove", { name: mediaName(video) })} onClick={() => act(() => removeMedia(port, d, video), t("e4.removed"))} /> : null}
          </div>
        ) : null}
        <p className="tiny" role="status">{filmWord}</p>
        {video !== null && kind !== "quiz" ? (
          <Field id={`${id}-min`} label={t("e4.minutes")} hint={t("e4.minutesHint")}>
            <input id={`${id}-min`} className="in" style={{ maxWidth: 140 }} inputMode="numeric" value={minutes} disabled={!can} onChange={(e) => setMinutes(e.target.value)} aria-describedby={`${id}-min-h`} />
          </Field>
        ) : null}
        {video !== null && finishOf(d.lesson) === "watch" && num(d.lesson["minutes"]) === null ? (
          <Note tone="t-warn" icon="triangle-alert">
            {t("e4.minutesMissing")}
          </Note>
        ) : null}
        {canMedia ? (
          <div className="row wrap">
            <Btn small icon="upload" disabled={busy} onClick={() => files.video.current?.click()}>
              {t("e4.upload")}
            </Btn>
            <Btn small icon="link" disabled={busy} onClick={() => setLinkOpen(true)}>
              {t("e4.youtube")}
            </Btn>
            <Btn small icon="link" disabled={busy} onClick={() => setLinkOpen(true)}>
              {t("e4.vimeo")}
            </Btn>
            <input ref={files.video} type="file" accept={ACCEPT.video} className="vh" tabIndex={-1} aria-hidden="true" onChange={pickFile("video")} />
          </div>
        ) : null}
        <p className="tiny">{t("e4.players")}</p>
      </div>
      <div className="s-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field id={`${id}-md`} label={t("e4.text")} hint={t("e2.mdHint")}>
          <textarea id={`${id}-md`} className="in m" style={{ minHeight: 150, fontSize: 12.5 }} value={body} disabled={!can} onChange={(e) => setBody(e.target.value)} aria-describedby={`${id}-md-h`} />
        </Field>
        <div className="col" style={{ gap: 6 }}>
          <span className="lbl" id={`${id}-pv`}>
            {t("e4.preview")}
          </span>
          <div className="card pad-s" style={{ minHeight: 150 }} aria-labelledby={`${id}-pv`} role="region">
            {sections.length === 0 ? <p className="tiny">{t("e4.previewEmpty")}</p> : null}
            {sections.map((s, i) => (
              <div key={i} className="col" style={{ gap: 6 }}>
                {s.title !== null ? <b>{s.title}</b> : null}
                <MdBlocks section={s} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="row wrap">
        {canMedia ? (
          <>
            <Btn small icon="paperclip" disabled={busy} onClick={() => files.file.current?.click()}>
              {t("e4.files")}
            </Btn>
            <Btn small icon="captions" disabled={busy} onClick={() => files.captions.current?.click()}>
              {t("e4.captions")}
            </Btn>
            <input ref={files.file} type="file" className="vh" tabIndex={-1} aria-hidden="true" onChange={pickFile("file")} />
            <input ref={files.captions} type="file" accept={ACCEPT.captions} className="vh" tabIndex={-1} aria-hidden="true" onChange={pickFile("captions")} />
          </>
        ) : null}
        {extras.map((m) => (
          <span key={str(m["id"])} className="tiny row" style={{ gap: 4 }}>
            {mediaName(m)}
            {m["kind"] === "captions" ? ` · ${t("e4.checked")}` : ""}
            {canMedia ? <IconBtn icon="x" kind="quiet" className="btn btn-q btn-sm" label={t("e4.remove", { name: mediaName(m) })} onClick={() => act(() => removeMedia(port, d, m), t("e4.removed"))} /> : null}
          </span>
        ))}
      </div>
    </Card>
  );

  const pick = (k: LessonKind) => act(() => setKind(port, d, k, t), t(`e4.isNow.${k}`));
  const kindCard = (
    <div className="col" style={{ gap: 16 }}>
      <Card title={t("e4.is")}>
        {locked ? (
          <Note tone="t-warn" icon="lock">
            {t("e4.kindLocked")}
          </Note>
        ) : null}
        <Radio name={`${id}-k`} checked={kind === "plain"} disabled={!canKind || locked || busy} onChange={() => pick("plain")} label={t("e4.k.plain")} />
        <Radio name={`${id}-k`} checked={kind === "work"} disabled={!canKind || locked || busy} onChange={() => pick("work")} label={t("e4.k.work")} />
        <Radio name={`${id}-k`} checked={kind === "peer"} disabled={!canKind || locked || busy} onChange={() => pick("peer")} label={t("e4.k.peer")} sub={t("e4.k.peerSub")} />
        <Radio name={`${id}-k`} checked={kind === "quiz"} disabled={!canKind || locked || busy} onChange={() => pick("quiz")} label={t("e4.k.quiz")} sub={t("e4.k.quizSub")} />
        {kind === "quiz" && d.assignment !== null ? (
          <div className="row">
            <Btn small icon="timer" onClick={() => goStaff("quizedit", str(d.assignment!["id"]))}>
              {t("e4.quizSettings")}
            </Btn>
            <Check checked={d.lesson["needs_check"] === true} disabled={!can || busy} onChange={(on) => act(() => port.update("lessons", d.lesson["id"], { needs_check: on }), t("e4.saved"))} label={t("e4.needsCheck")} sub={t("e4.needsCheckSub")} />
          </div>
        ) : null}
      </Card>
      {kind === "work" && d.assignment !== null ? <WorkCard port={port} held={held} assignment={d.assignment} onSaved={() => load()} /> : null}
      {kind === "peer" && d.assignment !== null ? (
        <Card title={t("e4.peerTitle")}>{peer === null ? (me.can("people", "read") ? <Loading /> : <p className="tiny">{t("e4.peerNoNames")}</p>) : <PeerSettings port={port} d={peer} assignment={d.assignment} onSaved={() => load()} />}</Card>
      ) : null}
    </div>
  );

  return (
    <Page
      title={heading}
      sub={place.n > 0 ? t("e4.sub", { module: place.module, n: place.n }) : str(d.course?.["title"])}
      actions={
        <>
          <Btn small icon="layers" onClick={() => goStaff("outline", str(d.lesson["course_id"]))}>
            {t("e4.outline")}
          </Btn>
          {can ? (
            <Btn
              kind="primary"
              small
              disabled={busy}
              onClick={() =>
                act(
                  () => saveLesson(port, d, title, body, readMinutes(minutes, t)),
                  (r) => ((r as { removed: number }).removed > 0 ? t("e4.savedCleaned", { n: (r as { removed: number }).removed }) : t("e4.saved")),
                )
              }
            >
              {t("e2.save")}
            </Btn>
          ) : null}
        </>
      }
    >
      <div className="s-cols r16">
        {editor}
        {kindCard}
      </div>
      {linkOpen ? <LinkDialog busy={busy} onClose={() => setLinkOpen(false)} onSave={(url) => act(() => addVideoLink(port, d, url, t).then(() => setLinkOpen(false)), t("e4.linkAdded"))} /> : null}
    </Page>
  );
}

function LinkDialog({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (url: string) => void }) {
  const { t } = useI18n();
  const id = useId();
  const [url, setUrl] = useState("");
  const ok = videoLink(url);
  return (
    <Dialog
      title={t("e4.linkTitle")}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn kind="primary" disabled={busy || ok === null} onClick={() => onSave(url)}>
            {t("e3.add")}
          </Btn>
        </>
      }
    >
      <Field id={id} label={t("e4.linkLabel")} hint={url.trim() !== "" && ok === null ? t("e4.linkRefused") : ok !== null ? t("e4.linkAs", { embed: ok.embed }) : t("e4.players")}>
        <input id={id} className="in m" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" value={url} onChange={(e) => setUrl(e.target.value)} aria-describedby={`${id}-h`} />
      </Field>
    </Dialog>
  );
}

function WorkCard({ port, assignment, held = false, onSaved }: { port: StaffPort; assignment: Row; held?: boolean; onSaved: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const zone = port.zone();
  const [v, setV] = useState<WorkInput>({
    instructions: str(assignment["instructions"]),
    due: assignment["due_at"] ? wallIn(str(assignment["due_at"]), zone) : "",
    points: assignment["points"] === null || assignment["points"] === undefined ? "" : str(assignment["points"]),
    late: assignment["late_allowed"] === true,
  });
  const [busy, setBusy] = useState(false);
  const can = !held && port.me().can("assignments", "update");
  return (
    <Card title={t("e4.workTitle")}>
      <Field id={`${id}-i`} label={t("e4.brief")} hint={t("e2.mdHint")}>
        <textarea id={`${id}-i`} className="in" style={{ minHeight: 90 }} value={v.instructions} disabled={!can} onChange={(e) => setV({ ...v, instructions: e.target.value })} />
      </Field>
      <div className="s-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field id={`${id}-d`} label={t("e4.due")} hint={t("e3.zone", { zone })}>
          <input id={`${id}-d`} type="datetime-local" className="in m" value={v.due} disabled={!can} onChange={(e) => setV({ ...v, due: e.target.value })} />
        </Field>
        <Field id={`${id}-p`} label={t("e4.points")}>
          <input id={`${id}-p`} className="in m" inputMode="decimal" value={v.points} disabled={!can} onChange={(e) => setV({ ...v, points: e.target.value })} />
        </Field>
      </div>
      <Check checked={v.late} disabled={!can} onChange={(late) => setV({ ...v, late })} label={t("e4.late")} />
      {can ? (
        <div className="row">
          <Btn
            kind="primary"
            small
            disabled={busy}
            onClick={() => {
              setBusy(true);
              saveWork(port, assignment, v, zone, t)
                .then(() => {
                  say(t("e4.workSaved"));
                  onSaved();
                })
                .catch((e: unknown) => say(e instanceof Error ? e.message : String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {t("e2.save")}
          </Btn>
        </div>
      ) : null}
    </Card>
  );
}
