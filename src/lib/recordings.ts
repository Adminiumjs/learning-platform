/**
 * Recordings of live classes (plan 92 §4.6, Q21 C, D19, D28): a link from the meeting tool or an uploaded file.
 *
 *   - Only a session marked "recorded" before it started gets one: its students were told (D19, LM22). A session
 *     not marked cannot be given a recording afterwards.
 *   - Only once the session has ended (E7's "After").
 *   - A link is https and nothing else.
 *   - Kept the school's days after the class (`settings.recordings_keep_days`, 90), then removed: `remove_on` is that
 *     day on the school's calendar. The engine's sweep of rows with no person is LA22; until then the date shows and
 *     the teacher or the office removes it ("Remove now").
 *   - Who saw the notice: each present student's attendance carries `recorded_notice_at`, stamped when they were
 *     shown it before joining. A present student without it is counted, so the teacher knows before sharing.
 */
import { addDays, dayIn } from "../staff/format.ts";

export const DEFAULT_KEEP_DAYS = 90;

export type RecordingProblem = "not_recorded" | "not_ended" | "bad_link" | "already";

export interface RecordingAsk {
  session: { recorded: boolean; endsAt: string };
  link: string;
  now: string;
  /** A recording this session already has. */
  has: boolean;
}

export function recordingProblem(a: RecordingAsk): RecordingProblem | null {
  if (!a.session.recorded) return "not_recorded";
  if (new Date(a.now).getTime() < new Date(a.session.endsAt).getTime()) return "not_ended";
  if (a.has) return "already";
  let url: URL;
  try {
    url = new URL(a.link.trim());
  } catch {
    return "bad_link";
  }
  return url.protocol === "https:" && url.hostname.includes(".") && url.username === "" && url.password === "" ? null : "bad_link";
}

/** The day a recording goes: `days` after the class's day on the school's calendar. */
export function removeOnFor(endsAt: string, days: number | null, zone: string): string {
  return addDays(dayIn(endsAt, zone), days === null || !Number.isInteger(days) || days < 1 ? DEFAULT_KEEP_DAYS : days);
}

/** Days left until it goes (0 on its last day); negative once past. */
export function daysLeft(removeOn: string, today: string): number {
  return Math.round((Date.parse(`${removeOn.slice(0, 10)}T12:00:00Z`) - Date.parse(`${today.slice(0, 10)}T12:00:00Z`)) / 86_400_000);
}

/** Present at a recorded session with no notice on record (it is stamped as the student joins, so a stamp is "before"). */
export function withoutNotice(attendance: readonly { mark: string; noticeAt: string | null }[]): number {
  return attendance.filter((a) => (a.mark === "present" || a.mark === "late") && a.noticeAt === null).length;
}
