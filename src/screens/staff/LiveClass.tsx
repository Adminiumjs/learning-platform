/**
 * E7 Live class (teachers, assistants, the head, the owner; comp P3 E7 During and After, 440 px,
 * `designs/plan-92/build/p3.mjs:88–99`), at `live-class/<session>`: the teacher's narrow panel beside the call. The
 * meeting link, whether it is recorded (D19), the session code and a new one (LA20), who is here (marked by the code or
 * by staff), the questions waiting, a quiz or a file opened now (LA2); after the session, T18's "Add the recording".
 * Drawn without the staff frame: it is a window of its own. The rule is `lib/live.ts`. Map: `workplan/92-t15a/6-live.md`.
 */
import { useEffect, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useI18n, type T } from "../../i18n/index.tsx";
import { attendanceOf, codeOf, countsOf, filesToShare, markWrite, phaseOf, questionsOf, quizzesToOpen, type Here, type Mark } from "../../lib/live.ts";
import { releaseWrites } from "../../lib/outline.ts";
import { nowOf } from "../../staff/clock.ts";
import { dayIn, fmtTime } from "../../staff/format.ts";
import { RowMenu } from "../../staff/menu.tsx";
import { Btn, Chip, Dialog, Field, Icon, Loading, Mono, Note, Toast, type Tone } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { staff, useStaff } from "../../staff/state.ts";
import { loadRecordings, RecordingAdd, type RecData } from "./Recordings.tsx";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";

export interface LiveData {
  session: Row;
  cls: Row | null;
  members: Row[];
  attendance: Row[];
  people: Row[];
  notes: Row[];
  posts: Row[];
  assignments: Row[];
  lessons: Row[];
  media: Row[];
  releases: Row[];
  rec: RecData | null;
}

export async function loadLive(port: StaffPort, sessionId: unknown): Promise<LiveData> {
  const me = port.me();
  const read = (ref: string) => (me.can(ref, "read") ? port.rows(ref) : Promise.resolve([] as Row[]));
  const [sessions, classes, members, attendance, people, notes, posts, assignments, lessons, media, releases] = await Promise.all(
    ["sessions", "classes", "class_members", "attendance", "people", "absence_notes", "posts", "assignments", "lessons", "lesson_media", "class_releases"].map(read),
  );
  const session = sessions!.find((s) => same(s["id"], sessionId));
  if (session === undefined) throw new Error(`no session ${str(sessionId)}`);
  const ofCourse = (rows: Row[]) => rows.filter((r) => same(r["course_id"], session["course_id"]));
  return {
    session,
    cls: classes!.find((c) => same(c["id"], session["class_id"])) ?? null,
    members: members!.filter((m) => same(m["class_id"], session["class_id"])),
    attendance: attendance!.filter((a) => same(a["session_id"], session["id"])),
    people: people!,
    notes: notes!,
    posts: ofCourse(posts!),
    assignments: ofCourse(assignments!),
    lessons: ofCourse(lessons!),
    media: ofCourse(media!),
    releases: releases!.filter((r) => same(r["class_id"], session["class_id"])),
    rec: me.can("recordings", "read") ? await loadRecordings(port) : null,
  };
}

/** A new code (LA20): Adminium makes one each time the code is shown again. */
export const newCode = (port: StaffPort, session: Row, now: string) => port.update("sessions", session["id"], { code_opened_at: now, ...(session["state"] === "planned" ? { state: "live" } : {}) });

/** Mark a student here, late or absent (by staff). */
export async function mark(port: StaffPort, session: Row, h: Here, to: Exclude<Mark, "none">): Promise<void> {
  const w = markWrite(session, h, to);
  if (w === null) return;
  if ("create" in w) await port.create("attendance", w.create);
  else await port.update("attendance", w.update.id, w.update.patch);
}

/** Open a quiz now for the live class (LA2), as E5's "Open now". */
export const openQuizNow = (port: StaffPort, quiz: Row, now: string) => port.update("assignments", quiz["id"], { opened_live_at: now });

/** Share a lesson's file now: the lesson opens to the class at this moment (its own date, if later, still holds). */
export async function shareNow(port: StaffPort, d: LiveData, lesson: Row, now: string): Promise<void> {
  const w = releaseWrites({ course: {}, modules: [], lessons: [lesson], prerequisites: [], classes: [], releases: d.releases, sessions: [], assignments: [] }, [lesson], str(d.session["class_id"]), now);
  for (const c of w.create) await port.create("class_releases", c);
  for (const u of w.update) await port.update("class_releases", u.id, { opens_at: u.opens_at });
}

const MARK_TONE: Record<Mark, Tone> = { present: "t-pos", late: "t-warn", absent: "t-n", excused: "t-n", none: "t-n" };

export default function LiveClass({ port, preload, sessionId, now: at, open: startOpen = null }: ScreenProps & { preload?: LiveData; sessionId?: string; now?: string; open?: "quiz" | "file" | null }) {
  const { t, locale, dir } = useI18n();
  const rest = useStaff((s) => s.rest);
  const theme = useStaff((s) => s.theme);
  const toast = useStaff((s) => s.toast);
  const school = useStaff((s) => s.school);
  const which = sessionId ?? rest;
  const [d, setD] = useState<LiveData | null>(preload ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<"quiz" | "file" | null>(startOpen);
  const [clock, setClock] = useState(at ?? nowOf(port));
  const me = port.me();
  const zone = port.zone();
  const load = () => {
    setError(null);
    if (which === null) return;
    loadLive(port, which)
      .then(setD)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (preload === undefined) load();
  }, [port, which]); // eslint-disable-line react-hooks/exhaustive-deps
  // The panel keeps up with the class (D25): the clock each half minute, the rows each half minute while it runs.
  useEffect(() => {
    if (at !== undefined) return;
    const timer = setInterval(() => {
      setClock(nowOf(port));
      if (preload === undefined) load();
    }, 30_000);
    return () => clearInterval(timer);
  }, [at, port, which]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    work()
      .then(() => {
        staff.set({ toast: { text: done } });
        setOpen(null);
        load();
      })
      .catch((e: unknown) => staff.set({ toast: { text: e instanceof Error ? e.message : String(e) } }))
      .finally(() => setBusy(false));
  };

  const wrap = (body: React.ReactNode, head?: React.ReactNode) => (
    <div className="lp staff-live" data-theme={theme} data-phone="true" dir={dir} lang={locale}>
      <main className="live-panel" aria-label={t("e7.panel")}>
        {head}
        <div className="col" style={{ padding: 14, gap: 12 }}>
          {body}
        </div>
      </main>
      {toast !== null ? <Toast text={toast.text} onDone={() => staff.set({ toast: null })} /> : null}
    </div>
  );
  if (which === null) return wrap(<Note>{t("e7.pick")}</Note>);
  if (error !== null) return wrap(<Note tone="t-danger" icon="circle-alert">{error}</Note>);
  if (d === null) return wrap(<Loading />);

  const s = d.session;
  const phase = phaseOf(s, clock);
  const head = (
    <div className="row" style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)", background: "var(--surface)" }}>
      <span className="s-logo" aria-hidden="true" style={{ width: 26, height: 26 }}>
        <Icon name="layout-grid" size={15} />
      </span>
      <b className="grow">
        {t("e7.session", { n: str(s["n"]) })} · <Mono>{`${fmtTime(str(s["starts_at"]), zone, locale)}–${fmtTime(str(s["ends_at"]), zone, locale)}`}</Mono>
      </b>
      <span className="tiny">
        <Mono>{fmtTime(clock, zone, locale)}</Mono>
      </span>
    </div>
  );

  if (phase === "after") {
    return wrap(
      d.rec !== null ? <RecordingAdd port={port} d={d.rec} sessionId={s["id"]} now={clock} onAdded={load} /> : <h2 className="h2">{t("rec.ended", { n: str(s["n"]) })}</h2>,
      head,
    );
  }

  const link = str(s["meeting_link"]) || str(d.cls?.["meeting_link"]);
  const code = codeOf(s, clock);
  const day = dayIn(str(s["starts_at"]), zone);
  const here = attendanceOf(d, s, day);
  const n = countsOf(here);
  const shown = here.slice(0, 7);
  const firstNote = here.find((h) => h.note !== null && !shown.includes(h))?.note ?? here.find((h) => h.note !== null)?.note ?? null;
  const asked = questionsOf(d.posts, d.people, s["course_id"], str(s["starts_at"]).slice(0, 10) === "" ? "" : new Date(Date.parse(str(s["starts_at"])) - 7 * 86_400_000).toISOString());
  const canCode = me.can("sessions", "update");
  const canMark = me.can("attendance", "create") && me.can("attendance", "update");
  const canQuiz = me.can("assignments", "update");
  const canShare = me.can("class_releases", "create");
  const quizzes = quizzesToOpen(d.assignments, s["course_id"], clock);
  const files = filesToShare(d.lessons, d.media, s["course_id"]);
  const markWords = (m: Mark, h: Here) => (m === "present" ? t("e7.present") : m === "late" ? t("e7.late") : m === "absent" || m === "excused" ? (h.note !== null ? t("e7.absentNote") : t("e7.absent")) : t("e7.notYet"));

  return wrap(
    <>
      {phase === "before" ? <Note icon="calendar-clock">{t("e7.before", { at: fmtTime(str(s["starts_at"]), zone, locale) })}</Note> : null}
      <div className="row">
        {link !== "" ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
            <Icon name="video" size={15} />
            <span>{t("e7.meeting")}</span>
          </a>
        ) : (
          <span className="tiny">{t("e7.noMeeting")}</span>
        )}
        <span className="tiny grow" style={{ textAlign: "end", overflowWrap: "anywhere" }}>
          <Mono>{link.replace(/^https:\/\//, "")}</Mono>
        </span>
      </div>
      {s["recorded"] === true ? (
        <div className="note t-danger" role="note">
          <Icon name="circle-dot" size={17} />
          <div>
            <b>{t("e7.recordingOn")}</b> {t("e7.recordingTold")}
          </div>
        </div>
      ) : (
        <Note tone="t-n" icon="info">
          {t("e7.notRecorded")}
        </Note>
      )}
      <div className="card pad-s col" style={{ gap: 6, alignItems: "center", textAlign: "center" }}>
        <span className="tiny">{t("e7.code")}</span>
        {code !== null ? (
          <>
            <span className="m" style={{ fontSize: 40, fontWeight: 600, letterSpacing: ".18em" }} aria-label={t("e7.codeIs", { code: code.code.split("").join(" ") })}>
              {code.code}
            </span>
            <span className="tiny">
              {t("e7.expires")} <Mono>{fmtTime(code.expires, zone, locale)}</Mono>
            </span>
          </>
        ) : (
          <span className="tiny">{t("e7.noCode")}</span>
        )}
        {canCode ? (
          <Btn small icon="refresh-cw" disabled={busy} onClick={() => act(() => newCode(port, s, clock), t("e7.codeShown"))}>
            {code === null ? t("e7.showCode") : t("e7.newCode")}
          </Btn>
        ) : null}
      </div>
      <div className="card pad-s col" style={{ gap: 6 }}>
        <div className="row">
          <b className="grow">{t("e7.attendance")}</b>
          <span className="tiny">
            <Mono>{n.here}</Mono> {t("e7.of")} <Mono>{n.of}</Mono> · <Mono>{n.late}</Mono> {t("e7.lateN")} · <Mono>{n.absentNoted}</Mono> {t("e7.absentNoted")}
          </span>
        </div>
        {shown.map((h) => (
          <div key={str(h.member["id"])} className="row" style={{ fontSize: 13 }}>
            <span className="grow">{h.name}</span>
            {canMark ? (
              <RowMenu
                label={t("e7.markFor", { name: h.name })}
                items={(["present", "late", "absent"] as const).map((m) => ({ label: markWords(m, h), run: () => act(() => mark(port, s, h, m), t("e7.marked", { name: h.name, mark: markWords(m, h) })) }))}
                trigger={(toggle, expanded) => (
                  <button type="button" className="linklike" aria-haspopup="menu" aria-expanded={expanded} aria-label={t("e7.markFor", { name: h.name })} onClick={toggle}>
                    <Chip tone={MARK_TONE[h.mark]}>{markWords(h.mark, h)}</Chip>
                  </button>
                )}
              />
            ) : (
              <Chip tone={MARK_TONE[h.mark]}>{markWords(h.mark, h)}</Chip>
            )}
          </div>
        ))}
        {here.length > shown.length || firstNote !== null ? (
          <span className="tiny">{[here.length > shown.length ? t("e7.more", { n: here.length - shown.length }) : null, firstNote !== null ? noteWords(firstNote, d.people, t) : null].filter((x) => x !== null).join(" · ")}</span>
        ) : null}
      </div>
      <div className="card pad-s col" style={{ gap: 6 }}>
        <b>{t("e7.questions")}</b>
        {asked.length === 0 ? <p className="tiny">{t("e7.noQuestions")}</p> : null}
        {asked.slice(0, 1).map((q) => (
          <p key={str(q.post["id"])} style={{ fontSize: 13 }}>
            {q.name}: {str(q.post["body"])}
          </p>
        ))}
        {asked.length > 1 ? <span className="tiny">{t("e7.moreQuestions", { n: asked.length - 1 })}</span> : null}
      </div>
      {canQuiz || canShare ? (
        <div className="row wrap">
          {canQuiz ? (
            <Btn small kind="primary" icon="timer" disabled={busy || quizzes.length === 0} onClick={() => setOpen("quiz")}>
              {t("e7.openQuiz")}
            </Btn>
          ) : null}
          {canShare ? (
            <Btn small icon="paperclip" disabled={busy || files.length === 0} onClick={() => setOpen("file")}>
              {t("e7.shareFile")}
            </Btn>
          ) : null}
        </div>
      ) : null}
      {open === "quiz" ? <PickDialog title={t("e7.openQuiz")} label={t("e7.whichQuiz")} rows={quizzes} busy={busy} onClose={() => setOpen(null)} onPick={(q) => act(() => openQuizNow(port, q, clock), t("e7.quizOpened", { quiz: str(q["title"]) }))} sub={t("e7.quizSub")} /> : null}
      {open === "file" ? <PickDialog title={t("e7.shareFile")} label={t("e7.whichFile")} rows={files} busy={busy} onClose={() => setOpen(null)} onPick={(l) => act(() => shareNow(port, d, l, clock), t("e7.fileShared", { lesson: str(l["title"]) }))} sub={t("e7.fileSub", { class: str(d.cls?.["name"] ?? school) })} /> : null}
    </>,
    head,
  );
}

function noteWords(note: Row, people: Row[], t: T): string {
  // The note's own words when it has them (the comp's "Note from the student: travelling"), else its kind (D21).
  if (str(note["note"]) !== "") return str(note["note"]);
  const who = str(people.find((p) => same(p["id"], note["person_id"]))?.["name"]);
  return t("e7.noteLine", { name: who, reason: t(`e7.reason.${(str(note["reason"]) || "absent") as "absent"}`) });
}

function PickDialog({ title, label, sub, rows, busy, onClose, onPick }: { title: string; label: string; sub: string; rows: Row[]; busy: boolean; onClose: () => void; onPick: (row: Row) => void }) {
  const { t } = useI18n();
  const [pick, setPick] = useState(str(rows[0]?.["id"] ?? ""));
  const row = rows.find((r) => same(r["id"], pick)) ?? null;
  return (
    <Dialog
      title={title}
      width={400}
      onClose={onClose}
      foot={
        <>
          <Btn kind="quiet" onClick={onClose}>
            {t("staff.cancel")}
          </Btn>
          <Btn kind="primary" disabled={busy || row === null} onClick={() => row !== null && onPick(row)}>
            {t("e7.openIt")}
          </Btn>
        </>
      }
    >
      <Field id="lp-live-pick" label={label}>
        <select id="lp-live-pick" className="in" value={pick} onChange={(e) => setPick(e.target.value)}>
          {rows.map((r) => (
            <option key={str(r["id"])} value={str(r["id"])}>
              {str(r["title"])}
            </option>
          ))}
        </select>
      </Field>
      <p className="tiny">{sub}</p>
    </Dialog>
  );
}
