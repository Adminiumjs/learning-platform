/**
 * Recordings on the staff side (plan 92 §4.6, Q21 C, D19, D28): the panels T15's live class mounts.
 *
 *   - `RecordingAdd`: E7's "After" (P3 E7, `designs/plan-92/build/p3.mjs:97`): "Session 9 has ended", "Add the
 *     recording" (a link from the meeting tool), "Upload a file", "Add", "Shown only to this class, removed after 90
 *     days." A file is sent through the staff session (LA33) and played to the class by a signed link (LA3).
 *   - `ClassRecordings`: a class's recordings, each with its session, how, who saw the notice, the day it goes and
 *     "Remove now".
 *
 * The rule is `lib/recordings.ts`. Map: `workplan/92-t18/4-recordings.md`.
 */
import { useId, useState } from "react";

import { useI18n, type T } from "../../i18n/index.tsx";
import { daysLeft, recordingProblem, removeOnFor, withoutNotice, DEFAULT_KEEP_DAYS } from "../../lib/recordings.ts";
import { fmtDate, fmtDay, fmtTime } from "../../staff/format.ts";
import { Btn, Card, Chip, Confirm, Field, Mono, Note, Table } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";

export interface RecData {
  settings: Row | null;
  sessions: Row[];
  classes: Row[];
  recordings: Row[];
  attendance: Row[];
}
const REFS = ["settings", "sessions", "classes", "recordings", "attendance"] as const;
export async function loadRecordings(port: StaffPort): Promise<RecData> {
  const [settings, sessions, classes, recordings, attendance] = (await Promise.all(REFS.map((r) => port.rows(r)))) as Row[][];
  return { settings: settings![0] ?? null, sessions: sessions!, classes: classes!, recordings: recordings!, attendance: attendance! };
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const same = (a: unknown, b: unknown) => str(a) === str(b);

export const keepDaysOf = (d: RecData) => num(d.settings?.["recordings_keep_days"]) ?? DEFAULT_KEEP_DAYS;

const PROBLEM: Record<NonNullable<ReturnType<typeof recordingProblem>>, "rec.p.notRecorded" | "rec.p.notEnded" | "rec.p.badLink" | "rec.p.already"> = {
  not_recorded: "rec.p.notRecorded",
  not_ended: "rec.p.notEnded",
  bad_link: "rec.p.badLink",
  already: "rec.p.already",
};

/** Add a session's recording as a link: checked by the rule, kept the school's days. */
export async function addRecording(port: StaffPort, d: RecData, sessionId: unknown, link: string, now: string, t: T): Promise<Row> {
  const session = d.sessions.find((s) => same(s["id"], sessionId));
  if (session === undefined) throw new Error(t("rec.p.noSession"));
  const has = d.recordings.some((r) => same(r["session_id"], session["id"]));
  const problem = recordingProblem({ session: { recorded: session["recorded"] === true, endsAt: str(session["ends_at"]) }, link, now, has });
  if (problem !== null) throw new Error(t(PROBLEM[problem]));
  return port.create("recordings", { session_id: session["id"], class_id: session["class_id"], kind: "link", link: link.trim().slice(0, 500), remove_on: removeOnFor(str(session["ends_at"]), keepDaysOf(d), port.zone()) });
}

/** Add a session's recording as an uploaded file (LA33): sent first, then its row, kept the school's days. */
export async function uploadRecording(port: StaffPort, d: RecData, sessionId: unknown, file: Blob, filename: string, now: string, t: T): Promise<Row> {
  const session = d.sessions.find((s) => same(s["id"], sessionId));
  if (session === undefined) throw new Error(t("rec.p.noSession"));
  const has = d.recordings.some((r) => same(r["session_id"], session["id"]));
  const problem = recordingProblem({ session: { recorded: session["recorded"] === true, endsAt: str(session["ends_at"]) }, link: "https://upload.invalid/", now, has });
  if (problem !== null) throw new Error(t(PROBLEM[problem]));
  const ref = await port.upload(file, { table: "recordings", column: "file", filename });
  return port.create("recordings", { session_id: session["id"], class_id: session["class_id"], kind: "file", file: ref, remove_on: removeOnFor(str(session["ends_at"]), keepDaysOf(d), port.zone()) });
}

export interface RecLine {
  row: Row;
  session: Row | undefined;
  left: number;
  without: number;
}

/** A class's recordings, newest session first, each with its days left and who was present without the notice. */
export function recordingsOf(d: RecData, classId: unknown, today: string): RecLine[] {
  return d.recordings
    .filter((r) => same(r["class_id"], classId))
    .map((row) => {
      const session = d.sessions.find((s) => same(s["id"], row["session_id"]));
      const att = d.attendance.filter((a) => same(a["session_id"], row["session_id"])).map((a) => ({ mark: str(a["mark"]), noticeAt: a["recorded_notice_at"] ? str(a["recorded_notice_at"]) : null }));
      return { row, session, left: daysLeft(str(row["remove_on"]), today), without: withoutNotice(att) };
    })
    .sort((a, b) => str(b.session?.["starts_at"]).localeCompare(str(a.session?.["starts_at"])));
}

/** E7's After: add the recording of a session that has ended. */
export function RecordingAdd({ port, d, sessionId, now, onAdded }: { port: StaffPort; d: RecData; sessionId: unknown; now: string; onAdded: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [upload, setUpload] = useState(false);
  const session = d.sessions.find((s) => same(s["id"], sessionId));
  if (session === undefined) return null;
  const had = d.recordings.find((r) => same(r["session_id"], session["id"]));
  const can = port.me().can("recordings", "create");
  const zone = port.zone();
  return (
    <section className="col" style={{ gap: 12 }} aria-labelledby={`${id}-h`}>
      <h2 className="h2" id={`${id}-h`}>
        {t("rec.ended", { n: str(session["n"]) })}
      </h2>
      {session["recorded"] !== true ? (
        <Note icon="info">{t("rec.notRecorded")}</Note>
      ) : had !== undefined ? (
        <Note tone="t-pos" icon="circle-check">
          {t("rec.added", { date: fmtDate(str(had["remove_on"]), zone) })}
        </Note>
      ) : (
        <>
          <Field id={`${id}-l`} label={t("rec.add")}>
            <input id={`${id}-l`} className="in m" inputMode="url" placeholder={t("rec.linkPlaceholder")} value={link} disabled={!can} onChange={(e) => setLink(e.target.value)} />
          </Field>
          <div className="row">
            <Btn small icon="upload" disabled={!can} onClick={() => setUpload(true)}>
              {t("rec.upload")}
            </Btn>
            <Btn
              small
              kind="primary"
              disabled={!can || busy || link.trim() === ""}
              onClick={() => {
                setBusy(true);
                setProblem(null);
                addRecording(port, d, session["id"], link, now, t)
                  .then(() => {
                    say(t("rec.addedSaid"));
                    setLink("");
                    onAdded();
                  })
                  .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {t("rec.addBtn")}
            </Btn>
          </div>
          {upload ? (
            <Field id={`${id}-f`} label={t("rec.upload")}>
              <input
                id={`${id}-f`}
                type="file"
                accept="video/mp4,video/webm,audio/mpeg"
                disabled={!can || busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file === undefined) return;
                  setBusy(true);
                  setProblem(null);
                  uploadRecording(port, d, session["id"], file, file.name, now, t)
                    .then(() => {
                      say(t("rec.addedSaid"));
                      onAdded();
                    })
                    .catch((err: unknown) => setProblem(err instanceof Error ? err.message : String(err)))
                    .finally(() => setBusy(false));
                }}
              />
            </Field>
          ) : null}
        </>
      )}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
      <p className="tiny">
        {t("rec.shownOnly")} <Mono>{String(keepDaysOf(d))}</Mono> {t("rec.days")}
      </p>
    </section>
  );
}

/** A class's recordings, with "Remove now". */
export function ClassRecordings({ port, d, classId, onChanged }: { port: StaffPort; d: RecData; classId: unknown; onChanged: () => void }) {
  const { t } = useI18n();
  const [removing, setRemoving] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const cls = d.classes.find((c) => same(c["id"], classId));
  const zone = port.zone();
  const lines = recordingsOf(d, classId, port.today());
  const can = port.me().can("recordings", "delete");
  const when = (iso: string) => `${fmtDay(iso, zone)}, ${fmtTime(iso, zone)}`;
  return (
    <Card title={t("rec.list", { name: str(cls?.["name"]) })} right={<Chip>{t("rec.classOnly")}</Chip>}>
      {lines.length === 0 ? (
        <p className="sub">{t("rec.none")}</p>
      ) : (
        <Table
          label={t("rec.listLabel")}
          cols={[t("rec.session"), t("rec.how"), t("rec.notice"), t("rec.goes"), ""]}
          rowKey={(i) => str(lines[i]!.row["id"])}
          rows={lines.map((l) => [
            <span>
              <b>{t("rec.sessionN", { n: str(l.session?.["n"]) })}</b>
              {l.session !== undefined ? <span className="tiny"> · {when(str(l.session["starts_at"]))}</span> : null}
            </span>,
            l.row["kind"] === "file" ? t("rec.file") : t("rec.link"),
            l.without === 0 ? <Chip tone="t-pos">{t("rec.allSaw")}</Chip> : <Chip tone="t-warn">{t("rec.without", { n: l.without })}</Chip>,
            <span>
              <Mono>{fmtDate(str(l.row["remove_on"]), zone)}</Mono>
              <span className="tiny"> · {l.left < 0 ? t("rec.overdue") : t(l.left === 1 ? "rec.leftOne" : "rec.left", { n: l.left })}</span>
            </span>,
            can ? (
              <Btn small kind="quiet" icon="trash-2" onClick={() => setRemoving(l.row)}>
                {t("rec.remove")}
              </Btn>
            ) : null,
          ])}
        />
      )}
      <p className="tiny">{t("rec.sweepWaits")}</p>
      {removing !== null ? (
        <Confirm
          title={t("rec.removeTitle")}
          confirm={t("rec.remove")}
          danger
          busy={busy}
          error={problem}
          onCancel={() => {
            setRemoving(null);
            setProblem(null);
          }}
          onConfirm={() => {
            setBusy(true);
            setProblem(null);
            port
              .remove("recordings", removing["id"])
              .then(() => {
                say(t("rec.removed"));
                setRemoving(null);
                onChanged();
              })
              .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
              .finally(() => setBusy(false));
          }}
        >
          <p>{t("rec.removeHelp")}</p>
        </Confirm>
      ) : null}
    </Card>
  );
}
