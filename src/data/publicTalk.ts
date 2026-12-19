/**
 * A course's own rows on a live install (LA35, Adminium 0.4.0-rc.19): its talk (S9), study rooms (S10), work (S11)
 * and peer review (S12), each read through the entry of the courses the learner holds (`public.ts`, `holds.via.entry:
 * "held"`). What the session reads is what the server lets it: a course the learner does not hold has no rows here.
 *
 * People are named by the short name a row keeps (`author_name`, LA39), never read from their own row; the school
 * answers as the school. A hidden post is read only by its author, with the decision's reason (`posts#mine`).
 */
import type { PublicClient } from "@adminiumjs/public-client";

import type { Row } from "./catalogue.ts";
import { refFor } from "./doors.ts";
import type { LearnerPort, PeerView, Post, Room, WorkItem, WorkView } from "./port.ts";
import { SignInError } from "./port.ts";

const MOST = 200;
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const id = (v: unknown): string => String(v);
const byTime = (a: Row, b: Row) => String(a["created_at"]).localeCompare(String(b["created_at"]));

/** A hand-in's files as the row keeps them (LA50): a list of the files Adminium holds, each with its id and name. */
type Kept = { id: string; name: string };
function keptFiles(v: unknown): Kept[] {
  const list = typeof v === "string" ? (JSON.parse(v) as unknown) : v;
  if (!Array.isArray(list)) return [];
  return list.flatMap((f) => (typeof f === "string" ? [{ id: f, name: f }] : typeof f === "object" && f !== null && "id" in f ? [{ id: String((f as { id: unknown }).id), name: String((f as { name?: unknown }).name ?? (f as { id: unknown }).id) }] : []));
}

async function rows(client: PublicClient, ref: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let n = 0; n < 20; n += 1) {
    const page = (await client.list<Row>(ref, { limit: MOST, offset: out.length })).data;
    out.push(...page);
    if (page.length < MOST) break;
  }
  return out;
}

/** The rubric's criteria, as the teacher wrote them (a JSON list of names and levels). */
function criteriaOf(rubric: Row | undefined): { name: string; levels: { label: string }[] }[] {
  const raw = rubric?.["criteria"];
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? (JSON.parse(raw) as unknown) : [];
  return Array.isArray(list) ? (list as { name: string; levels: { label: string }[] }[]) : [];
}

export type TalkDoors = Pick<
  LearnerPort,
  "posts" | "ask" | "reply" | "report" | "rooms" | "postToRoom" | "askLive" | "workList" | "work" | "saveDraft" | "handIn" | "peerReview" | "sendFeedback"
>;

export function liveTalk(client: PublicClient, now: () => number = Date.now): TalkDoors & { workItems(): Promise<WorkItem[]> } {
  const me = async (): Promise<string> => {
    if ((await client.signedInAs()) === null) throw new SignInError("other");
    const row = (await client.list<Row>("people", { limit: 1 })).data[0];
    if (row === undefined) throw new SignInError("other");
    return id(row["id"]);
  };
  const at = () => new Date(now()).toISOString();
  const assignment = async (assignmentId: string): Promise<Row> => {
    const found = (await rows(client, "assignments")).find((a) => id(a["id"]) === assignmentId);
    if (found === undefined) throw new SignInError("other");
    return found;
  };
  const mySubmission = async (assignmentId: string): Promise<Row | undefined> => (await rows(client, "submissions")).find((s) => id(s["assignment_id"]) === assignmentId);
  const named = (p: Row) => (str(p["staff_author"]) !== null ? "" : (str(p["author_name"]) ?? ""));

  const workItems = async (): Promise<WorkItem[]> => {
    if ((await client.signedInAs()) === null) return [];
    const [work, mine, given, sent] = await Promise.all([
      rows(client, "assignments").catch(() => [] as Row[]),
      rows(client, "submissions").catch(() => [] as Row[]),
      rows(client, "peer_assignments").catch(() => [] as Row[]),
      rows(client, "peer_reviews").catch(() => [] as Row[]),
    ]);
    const items: WorkItem[] = [];
    for (const a of work) {
      const due = str(a["due_at"]);
      if (a["kind"] === "work" && due !== null) {
        const s = mine.find((x) => id(x["assignment_id"]) === id(a["id"]));
        items.push({ kind: "work", id: id(a["id"]), courseId: id(a["course_id"]), title: str(a["title"]) ?? "", dueAt: due, draftSaved: s?.["state"] === "draft", handedIn: s !== undefined && s["state"] !== "draft" });
      }
      if (a["kind"] === "peer") {
        const mineToDo = given.filter((p) => id(p["assignment_id"]) === id(a["id"]));
        if (mineToDo.length === 0) continue;
        const done = mineToDo.filter((p) => sent.some((r) => id(r["peer_assignment_id"]) === id(p["id"]))).length;
        items.push({ kind: "peer", id: id(a["id"]), courseId: id(a["course_id"]), title: str(a["title"]) ?? "", dueAt: str(a["peer_ends_at"]) ?? due ?? "", left: mineToDo.length - done, of: mineToDo.length });
      }
    }
    return items.sort((x, y) => x.dueAt.localeCompare(y.dueAt));
  };

  return {
    workItems,
    posts: async (courseId, kind): Promise<Post[]> => {
      const who = await me();
      const [shown, own, decisions, lessons, modules] = await Promise.all([
        rows(client, "posts"),
        rows(client, "posts#mine").catch(() => [] as Row[]),
        rows(client, "report_decisions").catch(() => [] as Row[]),
        rows(client, "lessons").catch(() => [] as Row[]),
        rows(client, "modules").catch(() => [] as Row[]),
      ]);
      // The learner's own hidden posts, which only they read, beside everything the talk shows.
      const hiddenMine = own.filter((p) => p["hidden"] === true).map((p): Row => ({ ...p, person_id: who }));
      const talk = [...shown.filter((x) => !hiddenMine.some((p) => id(p["id"]) === id(x["id"]))), ...hiddenMine];
      return talk
        .filter((p) => id(p["course_id"]) === courseId && p["parent_id"] == null && p["room_id"] == null && (kind === "lesson" ? p["lesson_id"] != null : p["lesson_id"] == null))
        .sort(byTime)
        .map((p) => {
          const lesson = lessons.find((l) => id(l["id"]) === id(p["lesson_id"]));
          const unit = lesson === undefined ? undefined : modules.find((m) => id(m["id"]) === id(lesson["module_id"]));
          const answer = talk.filter((x) => id(x["parent_id"]) === id(p["id"])).sort(byTime)[0];
          return {
            id: id(p["id"]),
            by: named(p),
            mine: id(p["person_id"]) === who,
            at: String(p["created_at"]),
            lessonId: lesson === undefined ? null : id(lesson["id"]),
            lesson: lesson === undefined ? null : `${(str(unit?.["title"]) ?? "").split(" · ")[0]!} · ${str(lesson["title"]) ?? ""}`,
            body: str(p["body"]) ?? "",
            hidden: p["hidden"] === true ? { reason: str(decisions.find((d) => id(d["post_id"]) === id(p["id"]) && d["decision"] !== "kept")?.["reason"]) } : null,
            // The school answers as the school: a member of staff is not named on the learner's side.
            answer: answer === undefined ? null : { by: named(answer), role: str(answer["staff_author"]) !== null ? "teacher" : null, body: str(answer["body"]) ?? "", at: String(answer["created_at"]) },
          };
        });
    },
    ask: async (courseId, lessonId, body) => {
      await client.create("posts#mine", { course_id: courseId, ...(lessonId === null ? {} : { lesson_id: lessonId }), body });
    },
    reply: async (postId, body) => {
      const p = (await rows(client, "posts")).find((x) => id(x["id"]) === postId);
      if (p === undefined) throw new SignInError("other");
      await client.create("posts#mine", { course_id: p["course_id"], parent_id: postId, ...(p["lesson_id"] == null ? {} : { lesson_id: p["lesson_id"] }), ...(p["room_id"] == null ? {} : { room_id: p["room_id"] }), body });
    },
    report: async (postId, reason, note) => {
      await client.create("reports", { post_id: postId, reason, ...(note.trim() === "" ? {} : { note: note.trim().slice(0, 500) }) });
    },
    rooms: async (): Promise<Room[]> => {
      const who = await me();
      const [all, places, talk] = await Promise.all([rows(client, "rooms"), rows(client, "room_members"), rows(client, "posts")]);
      const inRooms = new Set(places.map((m) => id(m["room_id"])));
      return all
        .filter((r) => inRooms.has(id(r["id"])))
        .map((r) => ({
          id: id(r["id"]),
          name: str(r["name"]) ?? "",
          members: num(r["members"]) ?? 0,
          meetingLink: str(r["meeting_link"]),
          posts: talk
            .filter((p) => id(p["room_id"]) === id(r["id"]))
            .sort(byTime)
            .map((p) => ({ id: id(p["id"]), by: named(p), at: String(p["created_at"]), body: str(p["body"]) ?? "", mine: id(p["person_id"]) === who })),
        }));
    },
    postToRoom: async (roomId, body) => {
      const room = (await rows(client, "rooms")).find((r) => id(r["id"]) === roomId);
      if (room === undefined) throw new SignInError("other");
      await client.create("posts#mine", { course_id: room["course_id"], room_id: roomId, body });
    },
    // S16: asking the teacher during a class is a question in the course's talk.
    askLive: async (sessionId, text) => {
      const s = await client.get<Row>("sessions", sessionId);
      await client.create("posts#mine", { course_id: s["course_id"], body: text });
    },
    workList: workItems,
    work: async (assignmentId): Promise<WorkView> => {
      await me();
      const a = await assignment(assignmentId);
      const [held, sub, extensions] = await Promise.all([rows(client, "courses#held"), mySubmission(assignmentId), rows(client, "extensions").catch(() => [] as Row[])]);
      const course = held.find((c) => id(c["id"]) === id(a["course_id"]));
      const ext = extensions.find((x) => id(x["assignment_id"]) === assignmentId);
      const scale = course?.["grade_scale"];
      return {
        id: assignmentId,
        scale: scale === "twenty" || scale === "letters" ? scale : "percent",
        passMark: num(course?.["pass_mark"]),
        courseId: id(a["course_id"]),
        courseTitle: str(course?.["title"]) ?? "",
        title: str(a["title"]) ?? "",
        instructions: str(a["instructions"]),
        dueAt: str(a["due_at"]),
        extension: ext === undefined ? null : { until: String(ext["until"]), state: ext["state"] as "asked" | "granted" | "refused" },
        points: num(a["points"]),
        lateAllowed: a["late_allowed"] === true,
        submission:
          sub === undefined
            ? null
            : { state: sub["state"] as "draft", body: str(sub["body"]) ?? "", savedAt: str(sub["saved_at"]), handedInAt: str(sub["handed_in_at"]), late: sub["late"] === true, files: keptFiles(sub["files"]).map((f) => f.name) },
        // The released mark is S14's (grades); the brief shows none of its own here.
        grade: null,
      };
    },
    saveDraft: async (assignmentId, body) => {
      const sub = await mySubmission(assignmentId);
      if (sub !== undefined && sub["state"] !== "draft") throw new Error("handed in");
      const savedAt = at();
      if (sub === undefined) await client.create("submissions", { assignment_id: assignmentId, body, saved_at: savedAt, state: "draft" });
      else await client.update("submissions", id(sub["id"]), { body, saved_at: savedAt });
      return savedAt;
    },
    handIn: async (assignmentId, body, files) => {
      const a = await assignment(assignmentId);
      const ext = (await rows(client, "extensions").catch(() => [] as Row[])).find((x) => id(x["assignment_id"]) === assignmentId && x["state"] === "granted");
      const due = str(ext?.["until"]) ?? str(a["due_at"]);
      const late = due !== null && at() > due;
      if (late && a["late_allowed"] !== true) throw new Error("closed");
      const sub = await mySubmission(assignmentId);
      // New files go up first (LA50); the row is written with the whole list: the ones it kept, and the new ones.
      const picked = files.filter((f): f is File => typeof f !== "string");
      const uploaded: string[] = [];
      if (picked.length > 0) {
        const refs = (await client.config()).refs;
        const ref = refFor(refs, "submissions", "update") ?? "submissions";
        for (const file of picked) uploaded.push((await client.upload(ref, "files", file, file.name)).id);
      }
      const list = [...keptFiles(sub?.["files"]).map((f) => f.id), ...uploaded];
      const values = { body, state: "handed_in", ...(list.length > 0 ? { files: list } : {}) };
      if (sub === undefined) await client.create("submissions", { assignment_id: assignmentId, ...values });
      else await client.update("submissions", id(sub["id"]), values);
      return { late };
    },
    peerReview: async (assignmentId): Promise<PeerView> => {
      await me();
      const a = await assignment(assignmentId);
      const [given, work, sent, rubrics] = await Promise.all([rows(client, "peer_assignments"), rows(client, "submissions#peer"), rows(client, "peer_reviews"), rows(client, "rubrics").catch(() => [] as Row[])]);
      const criteria = criteriaOf(rubrics.find((r) => id(r["id"]) === id(a["rubric_id"])));
      return {
        assignmentId,
        title: str(a["title"]) ?? "",
        endsAt: str(a["peer_ends_at"]),
        items: given
          .filter((p) => id(p["assignment_id"]) === assignmentId)
          .map((p) => ({
            id: id(p["id"]),
            body: str(work.find((x) => id(x["id"]) === id(p["submission_id"]))?.["body"]) ?? "",
            files: [],
            sent: sent.some((r) => id(r["peer_assignment_id"]) === id(p["id"])),
          })),
        questions: criteria.map((c) => ({ text: c.name, levels: c.levels.map((l) => l.label) })),
      };
    },
    sendFeedback: async (peerAssignmentId, answers, improve) => {
      const p = (await rows(client, "peer_assignments")).find((x) => id(x["id"]) === peerAssignmentId);
      if (p === undefined) throw new SignInError("other");
      const a = await assignment(id(p["assignment_id"]));
      const criteria = criteriaOf((await rows(client, "rubrics").catch(() => [] as Row[])).find((r) => id(r["id"]) === id(a["rubric_id"])));
      const feedback = [...criteria.map((c, i) => `- ${c.name} ${answers[i] ?? ""}`), "", improve].join("\n").trim();
      await client.create("peer_reviews", { peer_assignment_id: peerAssignmentId, feedback });
    },
  };
}
