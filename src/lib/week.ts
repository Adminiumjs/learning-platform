/**
 * The weekly guardian summary (plan 92 §4.6; comp P2 F "Leo's week · 5–9 Oct": Attendance, Work, New grades,
 * Notices). One rule over rows, for the sample source and, once a guardian can read the ward's rows (LA10), the
 * live one; the Monday mail per active guardian link is a scheduled mail (LA19) to each active guardian link (LA10).
 *
 *   - The week is the school week BEFORE the one holding the day asked for (the summary goes out on Monday):
 *     Monday to Friday.
 *   - Attendance: present or late of the class's sessions held that week (cancelled ones do not count).
 *   - Work: pieces handed in that week; still due: open work due after the week, not handed in.
 *   - New grades: released marks graded that week. A mark not released is never shown.
 *   - Notices: the class's changes of the week the mail is read in (room, substitute, time, cancelled).
 */
export interface WeekRange {
  from: string;
  to: string;
}

const day = (iso: string) => iso.slice(0, 10);
const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Monday to Friday of the week before the one holding `weekOf` (a day or an instant, in the school's day). */
export function lastWeek(weekOf: string): WeekRange {
  const d = new Date(`${day(weekOf)}T00:00:00Z`);
  const back = ((d.getUTCDay() + 6) % 7) + 7;
  const from = addDays(day(weekOf), -back);
  return { from, to: addDays(from, 4) };
}

/** The week the mail is read in (the one holding `weekOf`), Monday to Friday: its notices. */
export const nextWeekOf = (r: WeekRange): WeekRange => ({ from: addDays(r.from, 7), to: addDays(r.to, 7) });

export const inWeek = (r: WeekRange, iso: string | null | undefined) => typeof iso === "string" && iso !== "" && r.from <= day(iso) && day(iso) <= r.to;

export interface WeekInput {
  sessions: { startsAt: string; cancelled: boolean }[];
  marks: { on: string; mark: string }[];
  handIns: (string | null)[];
  open: { title: string; dueAt: string; handedIn: boolean }[];
  grades: { title: string; mark: number | null; outOf: number | null; released: boolean; gradedAt: string | null }[];
}

export interface WeekCounts {
  present: number;
  classes: number;
  handedIn: number;
  due: string[];
  grades: { title: string; mark: number; outOf: number | null }[];
}

export function weekOf(r: WeekRange, x: WeekInput): WeekCounts {
  const end = Date.parse(`${r.to}T23:59:59Z`);
  return {
    present: x.marks.filter((m) => inWeek(r, m.on) && (m.mark === "present" || m.mark === "late")).length,
    classes: x.sessions.filter((s) => !s.cancelled && inWeek(r, s.startsAt)).length,
    handedIn: x.handIns.filter((h) => inWeek(r, h)).length,
    due: x.open.filter((w) => !w.handedIn && Date.parse(w.dueAt) > end).map((w) => w.title),
    grades: x.grades.flatMap((g) => (g.released && g.mark !== null && inWeek(r, g.gradedAt) ? [{ title: g.title, mark: g.mark, outOf: g.outOf }] : [])),
  };
}

/** Whether a week has anything to tell: a mail with nothing in it is not sent. */
export const isEmpty = (w: WeekCounts, notices: number) => w.classes === 0 && w.handedIn === 0 && w.due.length === 0 && w.grades.length === 0 && notices === 0;
