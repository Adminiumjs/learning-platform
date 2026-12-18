/**
 * E3 Course outline, the rule (plan 92 §5 E3, LA1, LA2; comp P3 E3, `designs/plan-92/build/p3.mjs:48–53`): a course's
 * modules and lessons in order, when each opens for a class, the release mode, prerequisites, the live parts, and the
 * writes that move things. Pure.
 *
 * When a lesson opens for a class: the later of the class's release (`class_releases`) and the lesson's own date
 * (`lessons.opens_at`), as the gate reads them (`manifest/gates.ts` CLASS_RELEASE and the lessons entry's filter). A
 * lesson with no release for the class never opens to it through the class.
 */
type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";
const byPos = (a: Row, b: Row) => Number(a["position"] ?? 0) - Number(b["position"] ?? 0) || Number(a["id"]) - Number(b["id"]);

export interface OutlineData {
  course: Row;
  modules: Row[];
  lessons: Row[];
  prerequisites: Row[];
  classes: Row[];
  releases: Row[];
  sessions: Row[];
  assignments: Row[];
}

/** The modules in order, each with its lessons in order; lessons in no module last. */
export function outlineOf(d: OutlineData): { module: Row | null; lessons: Row[] }[] {
  const mods = d.modules.slice().sort(byPos);
  const out = mods.map((m) => ({ module: m as Row | null, lessons: d.lessons.filter((l) => same(l["module_id"], m["id"])).sort(byPos) }));
  const loose = d.lessons.filter((l) => !mods.some((m) => same(m["id"], l["module_id"]))).sort(byPos);
  return loose.length > 0 ? [...out, { module: null, lessons: loose }] : out;
}

/** When a lesson opens for a class: the later of its release and its own date; null when the class has no release of it. */
export function opensFor(d: Pick<OutlineData, "releases">, lesson: Row, classId: string | null): string | null {
  const own = str(lesson["opens_at"]);
  if (classId === null) return own === "" ? "" : own;
  const r = d.releases.find((x) => same(x["class_id"], classId) && same(x["lesson_id"], lesson["id"]));
  if (r === undefined) return null;
  return [str(r["opens_at"]), own].filter((v) => v !== "").sort().pop() ?? "";
}

export type ModuleRelease = { kind: "open" } | { kind: "opens"; at: string } | { kind: "none" };

/** A module's chip for a class: open when every lesson is open, else when the next one opens, else not released. */
export function moduleRelease(d: OutlineData, lessons: Row[], classId: string | null, now: string): ModuleRelease {
  if (lessons.length === 0) return { kind: "open" };
  const at = lessons.map((l) => opensFor(d, l, classId));
  if (at.some((x) => x === null)) {
    const dated = at.filter((x): x is string => x !== null && x !== "" && x > now).sort();
    return dated.length > 0 ? { kind: "opens", at: dated[0]! } : { kind: "none" };
  }
  const later = (at as string[]).filter((x) => x !== "" && x > now).sort();
  return later.length === 0 ? { kind: "open" } : { kind: "opens", at: later[0]! };
}

export type ReleaseMode = "class" | "drip" | "all";

/** The release mode the course is in: a drip, dated releases per class, or everything at once. */
export function releaseMode(d: OutlineData, now: string): ReleaseMode {
  if (d.course["drip_days"] !== null && d.course["drip_days"] !== undefined && str(d.course["drip_days"]) !== "") return "drip";
  const later = d.lessons.some((l) => str(l["opens_at"]) > now) || d.releases.some((r) => d.classes.some((c) => same(c["id"], r["class_id"])) && str(r["opens_at"]) > now);
  return later ? "class" : "all";
}

/** The next lessons to open for a class: the module's title and when. */
export function nextOpening(d: OutlineData, classId: string, now: string): { module: string; at: string } | null {
  let best: { module: string; at: string } | null = null;
  for (const { module, lessons } of outlineOf(d)) {
    const r = moduleRelease(d, lessons, classId, now);
    if (r.kind === "opens" && (best === null || r.at < best.at)) best = { module: str(module?.["title"]).split(" · ")[0]!, at: r.at };
  }
  return best;
}

/** The writes that open a module's lessons for a class at a moment: one release row per lesson, made or moved. */
export function releaseWrites(d: OutlineData, lessons: Row[], classId: string, at: string): { create: Row[]; update: { id: unknown; opens_at: string }[] } {
  const create: Row[] = [];
  const update: { id: unknown; opens_at: string }[] = [];
  for (const l of lessons) {
    const r = d.releases.find((x) => same(x["class_id"], classId) && same(x["lesson_id"], l["id"]));
    if (r === undefined) create.push({ class_id: Number(classId), lesson_id: l["id"], opens_at: at });
    else if (str(r["opens_at"]) !== at) update.push({ id: r["id"], opens_at: at });
  }
  return { create, update };
}

/** A lesson's own date later than a moment: it still holds for everyone (the class's release can't open it sooner). */
export function heldBack(lessons: Row[], at: string): Row[] {
  return lessons.filter((l) => str(l["opens_at"]) !== "" && str(l["opens_at"]) > at);
}

/**
 * Moving a row up or down among its siblings: the two position writes, or none at an end. Positions that tie are
 * spread first so a swap always moves.
 */
export function moveWrites(siblings: Row[], id: unknown, dir: -1 | 1): { id: unknown; position: number }[] {
  const list = siblings.slice().sort(byPos);
  const i = list.findIndex((r) => same(r["id"], id));
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return [];
  const pos = list.map((r) => Number(r["position"] ?? 0));
  const distinct = new Set(pos).size === pos.length;
  if (!distinct) {
    // Spread first: every row its index + 1, then the two swapped.
    const out = list.map((r, k) => ({ id: r["id"], position: k + 1 }));
    out[i]!.position = j + 1;
    out[j]!.position = i + 1;
    return out.filter((w, k) => w.position !== pos[k]);
  }
  return [
    { id: list[i]!["id"], position: pos[j]! },
    { id: list[j]!["id"], position: pos[i]! },
  ];
}

/** "Complaints" needs "Making polite requests" done. */
export function prerequisiteLines(d: OutlineData): { row: Row; lesson: string; needs: string }[] {
  const title = (id: unknown) => str(d.lessons.find((l) => same(l["id"], id))?.["title"]);
  return d.prerequisites.map((p) => ({ row: p, lesson: title(p["lesson_id"]), needs: title(p["needs_lesson_id"]) }));
}

/** A prerequisite may not make a loop, nor need the lesson itself. */
export function prerequisiteProblem(d: OutlineData, lessonId: unknown, needsId: unknown): "self" | "twice" | "loop" | null {
  if (same(lessonId, needsId)) return "self";
  if (d.prerequisites.some((p) => same(p["lesson_id"], lessonId) && same(p["needs_lesson_id"], needsId))) return "twice";
  // A loop: does `needsId` already need `lessonId`, however far back?
  const seen = new Set<string>();
  const walk = (id: string): boolean => {
    if (same(id, lessonId)) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return d.prerequisites.filter((p) => same(p["lesson_id"], id)).some((p) => walk(str(p["needs_lesson_id"])));
  };
  return walk(str(needsId)) ? "loop" : null;
}

/** "Sessions 1–26 · Tue and Thu, 19:00–20:30" for a class, from its sessions; null with none. */
export function liveParts(d: OutlineData, classId: string | null, zone: string): { from: number; to: number; days: string[]; start: string; end: string } | null {
  const ss = d.sessions.filter((s) => (classId === null ? true : same(s["class_id"], classId)) && s["state"] !== "cancelled").sort((a, b) => Number(a["n"]) - Number(b["n"]));
  if (ss.length === 0) return null;
  const fmt = (v: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...o }).format(new Date(v));
  const order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const days = [...new Set(ss.map((s) => fmt(str(s["starts_at"]), { weekday: "short" })))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const first = ss[0]!;
  return { from: Number(first["n"]), to: Number(ss[ss.length - 1]!["n"]), days, start: fmt(str(first["starts_at"]), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), end: fmt(str(first["ends_at"]), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) };
}

export type LessonIcon = "timer" | "notebook-pen" | "users" | "circle-play";

/** The outline's icon for a lesson (the comp: a quiz's timer, an assignment's notebook, a peer review's people). */
export function lessonIcon(d: Pick<OutlineData, "assignments">, lesson: Row): LessonIcon {
  const a = d.assignments.find((x) => same(x["lesson_id"], lesson["id"]));
  const kind = a !== undefined ? str(a["kind"]) : str(lesson["kind"]);
  if (kind === "quiz") return "timer";
  if (kind === "peer") return "users";
  if (kind === "work" || kind === "assignment") return "notebook-pen";
  // Every other lesson is the comps' play mark, whatever its media (the outline is about order and release).
  return "circle-play";
}
