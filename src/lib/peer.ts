/**
 * Peer review (plan 92 §4.6, Q13 A, D7): who reviews whose work, the window, reassignment, and files without names.
 *
 *   - Peers give feedback, never a grade (D7): nothing here scores anything.
 *   - Nobody reviews their own work, nor the same work twice. Each piece is reviewed `count` times, and each reviewer
 *     gets `count` pieces when the class is large enough (a rotation over the hand-ins by id, so the plan is the same
 *     on every run and every engine).
 *   - Work handed in late joins the plan when the teacher asks: it goes to the reviewers with the fewest to do.
 *   - A review not sent when the window closes is "missed"; the teacher moves it to someone who sent all theirs,
 *     least loaded first. A missed review never counts against anyone's mark (there is no mark).
 *   - The reviewer sees the work's files as "File 1.pdf", "File 2.docx": never the author's file name.
 */

export interface PeerWork {
  /** The submission's id. */
  id: string;
  /** Its author. */
  personId: string;
}

export interface PeerPair {
  submissionId: string;
  reviewerId: string;
}

const byId = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

/**
 * The first plan for a window: each piece of work to `count` reviewers among the other authors. With n authors a
 * piece can have at most n − 1 reviewers; `count` is cut to that.
 */
export function planReviews(work: readonly PeerWork[], count: number): PeerPair[] {
  const sorted = [...work].sort((a, b) => byId(a.id, b.id));
  const n = sorted.length;
  const k = Math.max(0, Math.min(Math.floor(count), n - 1));
  const pairs: PeerPair[] = [];
  for (let i = 0; i < n; i += 1) for (let step = 1; step <= k; step += 1) pairs.push({ submissionId: sorted[(i + step) % n]!.id, reviewerId: sorted[i]!.personId });
  return pairs;
}

/** How many reviews each reviewer has in `pairs`. */
export function loads(pairs: readonly PeerPair[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of pairs) m.set(p.reviewerId, (m.get(p.reviewerId) ?? 0) + 1);
  return m;
}

/** Pick reviewers for one piece: not its author, not already on it, fewest reviews first, then by id. */
function pick(work: PeerWork, candidates: readonly string[], pairs: readonly PeerPair[], howMany: number, extra: ReadonlyMap<string, number> = new Map()): string[] {
  const load = loads(pairs);
  const already = new Set(pairs.filter((p) => p.submissionId === work.id).map((p) => p.reviewerId));
  return candidates
    .filter((c) => c !== work.personId && !already.has(c))
    .sort((a, b) => (load.get(a) ?? 0) + (extra.get(a) ?? 0) - ((load.get(b) ?? 0) + (extra.get(b) ?? 0)) || byId(a, b))
    .slice(0, howMany);
}

/**
 * Work that joined after the plan (handed in late, or the teacher's "Assign reviewers" again): each piece with fewer
 * than `count` reviewers gets more, from the class's authors, the least loaded first. Returns only the new pairs.
 */
export function topUp(work: readonly PeerWork[], existing: readonly PeerPair[], count: number): PeerPair[] {
  const authors = [...new Set(work.map((w) => w.personId))].sort(byId);
  const added: PeerPair[] = [];
  for (const w of [...work].sort((a, b) => byId(a.id, b.id))) {
    const all = [...existing, ...added];
    const have = all.filter((p) => p.submissionId === w.id).length;
    const want = Math.min(count, authors.length - 1) - have;
    if (want <= 0) continue;
    for (const reviewerId of pick(w, authors, all, want)) added.push({ submissionId: w.id, reviewerId });
  }
  return added;
}

export type PeerTask = PeerPair & {
  /** The `peer_assignments` row. */
  id: string;
  sent: boolean;
};

export type WindowState = "not_set" | "open" | "closed";

export function windowState(endsAt: string | null, now: string): WindowState {
  if (endsAt === null) return "not_set";
  return new Date(now).getTime() > new Date(endsAt).getTime() ? "closed" : "open";
}

export type TaskState = "sent" | "waiting" | "missed";
export function taskState(task: Pick<PeerTask, "sent">, window: WindowState): TaskState {
  if (task.sent) return "sent";
  return window === "closed" ? "missed" : "waiting";
}

/**
 * Missed reviews moved on: each to someone who sent all of theirs (and so is free), not the author, not already on
 * that work, the least loaded first. A missed review with no one free stays where it is. Returns `task id → reviewer`.
 */
export function reassignMissed(tasks: readonly PeerTask[], work: readonly PeerWork[]): Map<string, string> {
  const authorOf = new Map(work.map((w) => [w.id, w.personId]));
  const missed = tasks.filter((t) => !t.sent).sort((a, b) => byId(a.id, b.id));
  const reviewers = [...new Set(tasks.map((t) => t.reviewerId))];
  const free = reviewers.filter((r) => tasks.filter((t) => t.reviewerId === r).every((t) => t.sent)).sort(byId);
  const moves = new Map<string, string>();
  const extra = new Map<string, number>();
  const pairs = tasks.map((t) => ({ submissionId: t.submissionId, reviewerId: t.reviewerId }));
  for (const t of missed) {
    const author = authorOf.get(t.submissionId);
    if (author === undefined) continue;
    const [to] = pick({ id: t.submissionId, personId: author }, free, pairs, 1, extra);
    if (to === undefined) continue;
    moves.set(t.id, to);
    pairs.push({ submissionId: t.submissionId, reviewerId: to });
    extra.set(to, (extra.get(to) ?? 0) + 1);
  }
  return moves;
}

/** A file as a reviewer sees it: "File 2.pdf", its extension kept (lower case, letters and digits only), never its name. */
export function strippedName(name: string, index: number): string {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  return /^[a-z0-9]{1,8}$/.test(ext) ? `File ${String(index + 1)}.${ext}` : `File ${String(index + 1)}`;
}
