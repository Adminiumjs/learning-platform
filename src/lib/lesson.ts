/**
 * E4 Lesson editor, the rule (plan 92 §5 E4, D47, LA3, LA14; comp P3 E4, `designs/plan-92/build/p3.mjs:54–61`): which
 * video links are taken, what a lesson is (plain, an assignment, a peer review, a quiz) and the writes that change it.
 * Pure.
 *
 * Video links: the engine embeds a fixed list of players on a customer page, each by its own frame origin, and only the
 * ones the owner switched on in Studio (LA3, `media-players.ts` in Adminium). A link is kept as that player's own
 * embed address, so the customer page frames exactly what the policy allows; any other link is refused here.
 */
type Row = Record<string, unknown>;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const same = (a: unknown, b: unknown) => str(a) === str(b) && str(a) !== "";

export type Player = "youtube" | "vimeo";

/** A link to a film on YouTube or Vimeo, as that player's embed address (YouTube's no-cookie one); null for any other. */
export function videoLink(input: string): { player: Player; embed: string } | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username !== "" || u.password !== "") return null;
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, "");
  const yt = /^[A-Za-z0-9_-]{11}$/;
  let id: string | null = null;
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else id = /^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[1] ?? null;
  } else if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
  if (id !== null) return yt.test(id) ? { player: "youtube", embed: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const v = /^\/(?:video\/)?(\d{6,12})(?:\/([0-9a-f]{6,20}))?\/?$/.exec(u.pathname);
    if (v === null) return null;
    // A private film's hash travels as `h`, the player's own parameter.
    return { player: "vimeo", embed: `https://player.vimeo.com/video/${v[1]}${v[2] === undefined ? "" : `?h=${v[2]}`}` };
  }
  return null;
}

/** What a lesson is, as E4's radios say it. */
export type LessonKind = "plain" | "work" | "peer" | "quiz";

/** The lesson's assignment (one per lesson), if any. */
export const assignmentOf = (assignments: Row[], lesson: Row): Row | null => assignments.find((a) => same(a["lesson_id"], lesson["id"])) ?? null;

export function kindOf(_lesson: Row, assignment: Row | null): LessonKind {
  if (assignment !== null) return (["work", "peer", "quiz"] as const).find((k) => k === assignment["kind"]) ?? "work";
  return "plain";
}

/** The lesson's own kind column for each: a plain lesson is its video's or its text's. */
export function lessonKindColumn(kind: LessonKind, media: Row[]): string {
  if (kind === "quiz") return "quiz";
  if (kind === "work" || kind === "peer") return "assignment";
  return media.some((m) => m["kind"] === "video" || m["kind"] === "video_link") ? "video" : "text";
}

/** A new assignment for a lesson: the lesson's title, one attempt, answers shown when the window closes. */
export function newAssignment(lesson: Row, kind: Exclude<LessonKind, "plain">): Row {
  return {
    course_id: lesson["course_id"],
    lesson_id: lesson["id"],
    kind,
    title: str(lesson["title"]).slice(0, 140),
    attempts: 1,
    reveal: "after_close",
    locked: false,
    late_allowed: false,
    ...(kind === "peer" ? { peer_count: 2 } : {}),
  };
}

/** Whether a lesson's kind may still change: never once work is handed in or a quiz has been started. */
export function kindLocked(assignment: Row | null, submissions: Row[], attempts: Row[]): boolean {
  if (assignment === null) return false;
  if (assignment["locked"] === true) return true;
  return submissions.some((s) => same(s["assignment_id"], assignment["id"]) && s["state"] !== "draft") || attempts.some((a) => same(a["assignment_id"], assignment["id"]));
}

/** "Unit 4 · lesson 2": the module's short title and the lesson's place in it. */
export function placeOf(lesson: Row, module: Row | null, siblings: Row[]): { module: string; n: number } {
  const list = siblings.filter((l) => same(l["module_id"], lesson["module_id"])).sort((a, b) => Number(a["position"] ?? 0) - Number(b["position"] ?? 0));
  return { module: str(module?.["title"]).split(" · ")[0]!, n: list.findIndex((l) => same(l["id"], lesson["id"])) + 1 };
}

/** The file kinds E4 takes: a film, captions (WebVTT, LA14), a file to download. */
export const ACCEPT = { video: "video/mp4,video/webm,.mp4,.webm,.m4v", captions: ".vtt,text/vtt", file: "" } as const;

/** Whether a file column holds a film on the video service (`vid_…`) rather than a file kept by Adminium. */
export const onVideoService = (ref: unknown): boolean => typeof ref === "string" && /^vid_[A-Za-z0-9]+$/.test(ref.trim());

/** Captions must be WebVTT: the file starts with its signature. */
export function isVtt(head: string): boolean {
  return /^﻿?WEBVTT(?:[ \t]|\r?\n|$)/.test(head);
}
