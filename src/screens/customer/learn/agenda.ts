/**
 * What the learner's screens read from their week (S7, S15): the live class to
 * show, the work due, the next lesson of a course. Pure, so the tests and the
 * gallery read the same answers the app draws.
 */
import type { AgendaItem, OutlineModule } from "../../../data/port.ts";

export type SessionItem = Extract<AgendaItem, { kind: "session" }>;
export type DueItem = Exclude<AgendaItem, SessionItem>;

export const isSession = (i: AgendaItem): i is SessionItem => i.kind === "session";
export const whenOf = (i: AgendaItem): string => (isSession(i) ? i.startsAt : i.dueAt);

/** The live class to show: the one under way, else the next to start. */
export function liveNow(items: readonly AgendaItem[], now: string): SessionItem | null {
  return items.filter(isSession).find((s) => s.endsAt > now) ?? null;
}

/** Work still to do, by when it is due. */
export function dueFrom(items: readonly AgendaItem[], now: string): DueItem[] {
  return items
    .filter((i): i is DueItem => !isSession(i) && i.dueAt > now)
    .filter((i) => !(i.kind === "work" && i.handedIn) && !(i.kind === "peer" && i.left === 0))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

/** A session may be joined from 15 minutes before it starts until it ends. */
export const joinable = (s: { startsAt: string; endsAt: string }, now: string): boolean =>
  Date.parse(now) >= Date.parse(s.startsAt) - 15 * 60_000 && now < s.endsAt;

export type NextLesson = { open: true; id: string; position: number; title: string } | { open: false; module: string; opensAt: string };

/** Where a learner picks up: the lesson after the ones done, or when its unit opens. Null when all are done. */
export function nextLesson(outline: readonly OutlineModule[], done: number, now: string): NextLesson | null {
  const lessons = outline.flatMap((m) => m.lessons.map((l) => ({ ...l, module: m.title })));
  const next = lessons[done];
  if (next === undefined) return null;
  if (next.opensAt !== null && next.opensAt > now) return { open: false, module: next.module, opensAt: next.opensAt };
  return { open: true, id: next.id, position: done + 1, title: next.title };
}

/** The first lesson still locked: S7b's "Unit 5 · Meetings opens …". */
export function firstLock(outline: readonly OutlineModule[], now: string): { module: string; opensAt: string } | null {
  for (const m of outline) for (const l of m.lessons) if (l.opensAt !== null && l.opensAt > now) return { module: m.title, opensAt: l.opensAt };
  return null;
}
