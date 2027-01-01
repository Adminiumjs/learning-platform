/**
 * The customer doors Adminium 0.4.0-rc.16/17 opened (plan 92 LA1–LA3, LA6, LA7, LA10, LA13, LA20, LA24, LA25), on a
 * live install: each method of the learner's port that used to wait, through the entries of `src/manifest/public.ts`
 * and `gates.ts` and the doors `doors.ts` sends. `publicSource` takes these over its waiting ones.
 *
 * What a learner reads here is what the server lets their session read: a lesson of a course they do not hold is
 * not there (404), not hidden by this file. Names of other people (a seat holder, a classmate) are never read: the
 * public entries show none.
 */
import { finishWord } from "../lib/finish.ts";
import type { PublicClient } from "@adminiumjs/public-client";

import type { Row } from "./catalogue.ts";
import { DoorError, refFor, type RawDoors } from "./doors.ts";
import type { Agenda, AgendaItem, CodeResult, DeviceView, GuardianInvite, GuardianLinkView, LearnerPort, LessonFilm, LessonNote, LessonStep, LessonView, LiveSession, OutlineModule, Places, TeamView, WardCard, WardView, WardWeek } from "./port.ts";
import { NotInTestMode, WaitingDoor } from "./port.ts";
import { myInvoices } from "./publicFees.ts";
import { videoLink } from "../lib/lesson.ts";
import { lastWeek, weekOf } from "../lib/week.ts";

const MOST = 200;
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const id = (v: unknown): string => String(v);
const byPosition = (a: Row, b: Row) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0);

/** Every row of a ref the session reads, page by page (a learner's own rows, a course's outline). */
async function rows(client: PublicClient, ref: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let n = 0; n < 20; n += 1) {
    const page = (await client.list<Row>(ref, { limit: MOST, offset: out.length })).data;
    out.push(...page);
    if (page.length < MOST) break;
  }
  return out;
}

/** Every row of a ref, read for a ward (`x-adminium-public-for`, LA10). */
async function wardRows(raw: RawDoors, name: string, student: string): Promise<Row[]> {
  const ref = await raw.ref(name, "read");
  return (await raw.send<{ data: Row[] }>("GET", `/public/records/${ref}?limit=${String(MOST)}`, undefined, { "x-adminium-public-for": student })).data;
}

const need = (raw: RawDoors | null, waits: string[]): RawDoors => {
  if (raw === null) throw new WaitingDoor(waits);
  return raw;
};

/** A guardian link as the public door answers it (`GET /public/guardians`). */
interface LinkWire {
  id: string;
  state: string;
  person: { key: string; name: string | null };
  guardianProved: boolean;
  studentAccepted: boolean;
  officeConfirmed: boolean;
  reaches: boolean;
}

/** The person's links: who they follow, and who follows them. */
async function links(raw: RawDoors): Promise<{ following: LinkWire[]; followedBy: LinkWire[] }> {
  return (await raw.send<{ data: { following: LinkWire[]; followedBy: LinkWire[] } }>("GET", "/public/guardians")).data;
}

export type LiveDoors = Pick<
  LearnerPort,
  | "devices"
  | "myData"
  | "outline"
  | "places"
  | "calendarFeed"
  | "resetCalendarFeed"
  | "guardianLinks"
  | "answerGuardian"
  | "endGuardian"
  | "wards"
  | "ward"
  | "wardWeek"
  | "sendAbsence"
  | "answerApproval"
  | "guardian"
  | "team"
  | "inviteSeat"
  | "removeSeat"
  | "lesson"
  | "savePosition"
  | "addTime"
  | "markDone"
  | "notes"
  | "addNote"
  | "editNote"
  | "deleteNote"
  | "agenda"
  | "liveSession"
  | "sendSessionCode"
  | "invitation"
  | "proveInviteEmail"
  | "checkInviteCode"
>;

export function liveDoors(client: PublicClient, raw: RawDoors | null, now: () => number = Date.now): LiveDoors {
  const isDone = (p: Row): boolean => Number(p["done"]) === 1;
  /**
   * The lesson changed since this learner began it (its film's length set at last, a check added): Adminium is asked to
   * read it again onto their progress. And a lesson with a check has its row before the check is passed. Neither is ever
   * in the page's way.
   */
  const readAgain = async (lesson: Row, progress: Row | undefined): Promise<void> => {
    const seen = new Date(now()).toISOString();
    try {
      if (progress === undefined) {
        if (finishWord(lesson["finish"]) === "check") await client.create("progress", { lesson_id: id(lesson["id"]), seen_at: seen });
        return;
      }
      const held = (now: string, first: string) => num(progress[now]) ?? num(progress[first]);
      if (!isDone(progress) && (held("finish_now", "finish") !== num(lesson["finish"]) || (held("minutes_now", "minutes") ?? 0) !== (num(lesson["minutes"]) ?? 0))) await client.update("progress", id(progress["id"]), { facts_asked_at: seen });
    } catch {
      // Asked again the next time the lesson is opened.
    }
  };
  /** Lessons ticked before Adminium kept the day: asked for it, so the lessons that wait for them open. */
  const keepDays = async (ticked: Row[]): Promise<void> => {
    for (const p of ticked) {
      if (isDone(p) && str(p["completed_at"]) === null) await client.update("progress", id(p["id"]), { facts_asked_at: new Date(now()).toISOString() }).catch(() => undefined);
    }
  };
  const progressOf = async (lessonId: string): Promise<Row | undefined> => (await rows(client, "progress")).find((p) => id(p["lesson_id"]) === lessonId);
  /**
   * One row a lesson: where it was made a moment ago (the page opened it, another tab did), that one is written. It is made
   * bare and written after: a lesson is finished by a change of its row, which Adminium hears at once.
   */
  const keep = async (lessonId: string, row: Row | undefined, values: (row: Row | undefined) => Row): Promise<Row> => {
    if (row !== undefined) return client.update<Row>("progress", id(row["id"]), values(row));
    const made = await client.create<Row>("progress", { lesson_id: lessonId }).catch(async (e: unknown) => {
      const there = await progressOf(lessonId);
      if (there === undefined) throw e;
      return there;
    });
    return client.update<Row>("progress", id(made["id"]), values(made));
  };
  // P2 A: the invitation's page, opened from its e-mail (`guardian/<link>`). The guardian proves the mailbox by the
  // school's ordinary sign-in code; Adminium stamps the proof on the link for that verified session (LA10). Before it,
  // nothing of the link is read: the page names no student to a stranger holding the address.
  let invitedAs = "";
  const invitation = async (linkId: string): Promise<GuardianInvite | null> => {
    const school = str((await client.list<Row>("settings", { limit: 1 })).data[0]?.["school_name"]) ?? "";
    if ((await client.signedInAs()) === null) return { student: "", school, ended: false, proved: null };
    const link = (await links(need(raw, ["LA10"]))).following.find((l) => l.id === linkId);
    if (link === undefined) return null;
    const student = link.person.name ?? "";
    if (link.state === "ended") return { student, school, ended: true, proved: null };
    // Proved now, by this session; the school's outside check comes next (an adult student's own yes is on their account).
    return { student, school, ended: false, proved: link.guardianProved ? { on: new Date(now()).toISOString(), waitingFor: link.studentAccepted ? "office" : link.officeConfirmed ? "student" : "office" } : null };
  };

  return {
    invitation,
    proveInviteEmail: async (_linkId, email) => {
      invitedAs = email.trim();
      await client.requestLink({ email: invitedAs, lang: typeof document === "undefined" ? "en-US" : document.documentElement.lang || "en-US" });
    },
    checkInviteCode: async (linkId, code): Promise<GuardianInvite | CodeResult> => {
      const result = await client.verifyLinkCode({ email: invitedAs, code: code.replace(/\s/g, "") });
      if (!result.ok) return { ok: false, triesLeft: result.triesLeft };
      return (await invitation(linkId)) ?? { ok: true };
    },
    devices: async (): Promise<DeviceView[]> =>
      (await client.devices()).map((d) => ({
        id: d.id,
        kind: /android|iphone|ipad|mobile/i.test(d.label ?? "") ? "smartphone" : "laptop",
        name: d.label ?? "",
        thisDevice: d.current,
        keptUntil: new Date(d.expiresAt).toISOString(),
        lastSeen: new Date(d.lastUsedAt).toISOString(),
      })),
    // S20 (LA25): the person's own rows, as Adminium finds them for an access request.
    myData: async () => {
      const file = await client.downloadMyData();
      return { blob: file.blob, filename: file.filename ?? "my-data.zip" };
    },

    // S2 (LA24): a published course's modules and lesson titles, which a visitor reads.
    outline: async (courseId): Promise<OutlineModule[]> => {
      const [modules, lessons] = await Promise.all([rows(client, "modules"), rows(client, "lessons#outline")]);
      const mine = (m: Row) => lessons.filter((l) => id(l["module_id"]) === id(m["id"])).sort(byPosition);
      return modules
        .filter((m) => id(m["course_id"]) === courseId)
        .sort(byPosition)
        .map((m) => ({ id: id(m["id"]), title: str(m["title"]) ?? "", lessons: mine(m).map((l) => ({ id: id(l["id"]), title: str(l["title"]) ?? "", preview: l["preview"] === true, opensAt: str(l["opens_at"]) })) }));
    },
    // S2/S5 (LA24): whether a course's class is full, and the learner's own place on its waiting list.
    places: async (courseId): Promise<Places | null> => {
      const classes = (await rows(client, "classes")).filter((c) => id(c["course_id"]) === courseId && c["state"] !== "ended");
      const open = classes.find((c) => num(c["places"]) !== null) ?? classes[0];
      if (open === undefined) return null;
      const [members, waiting] = await Promise.all([rows(client, "class_members#places"), (await client.signedInAs()) === null ? Promise.resolve([] as Row[]) : rows(client, "waiting_list")]);
      const taken = members.filter((m) => id(m["class_id"]) === id(open["id"]) && m["left_on"] == null).length;
      const places = num(open["places"]);
      const mine = waiting.some((w) => id(w["class_id"]) === id(open["id"]) && (w["state"] === "waiting" || w["state"] === "offered"));
      // How many others wait is the school's to know: the public side counts only the learner's own place.
      return { classId: id(open["id"]), full: places !== null && taken >= places, waiting: mine ? 1 : 0, mine };
    },

    // S15 (LA7): the person's private calendar link, and a new one in its place.
    calendarFeed: async () => (await need(raw, ["LA7"]).send<{ data: { link: string } }>("GET", "/public/calendar-feed")).data.link,
    resetCalendarFeed: async () => (await need(raw, ["LA7"]).send<{ data: { link: string } }>("POST", "/public/calendar-feed/renew", {})).data.link,

    // S20 (LA10): who follows the learner, and their answer.
    guardianLinks: async (): Promise<GuardianLinkView[]> =>
      (await links(need(raw, ["LA10"]))).followedBy.map((l) => ({
        id: l.id,
        name: l.person.name ?? "",
        state: l.state === "ended" ? "ended" : l.reaches ? "active" : l.guardianProved ? "asked" : "waiting",
        since: null,
        endedOn: null,
        endedByMe: false,
        byOffice: l.officeConfirmed,
        copies: l.reaches,
      })),
    answerGuardian: async (linkId, accept) => {
      await need(raw, ["LA10"]).send("POST", `/public/guardians/${encodeURIComponent(linkId)}/${accept ? "accept" : "end"}`, {});
    },
    endGuardian: async (linkId) => {
      await need(raw, ["LA10"]).send("POST", `/public/guardians/${encodeURIComponent(linkId)}/end`, {});
    },
    // G1, G2 (LA10): the students a guardian's proved link reaches, read with the student's key.
    wards: async (): Promise<WardCard[]> => (await links(need(raw, ["LA10"]))).following.filter((l) => l.reaches).map((l) => ({ id: l.person.key, name: l.person.name ?? "", className: null, year: null })),
    ward: async (studentId): Promise<WardView> => {
      const r = need(raw, ["LA10"]);
      const link = (await links(r)).following.find((l) => l.person.key === studentId && l.reaches);
      if (link === undefined) throw new DoorError(403, "PUBLIC_NOT_GUARDIAN", "No active link reaches this student.");
      const [grades, cards, attendance, notes, approvals] = await Promise.all([
        wardRows(r, "grades", studentId),
        wardRows(r, "report_cards", studentId),
        wardRows(r, "attendance", studentId),
        wardRows(r, "absence_notes", studentId),
        wardRows(r, "approvals", studentId),
      ]);
      return {
        student: { id: studentId, name: link.person.name ?? "", className: null, year: null },
        next: null,
        classToday: false,
        classDays: [],
        changes: [],
        notices: [],
        due: [],
        grades: grades.map((g) => ({ id: id(g["id"]), title: "", mark: num(g["mark"]) ?? 0, outOf: null, scale: "percent" as const })),
        reportCards: cards.map((c) => ({
          id: id(c["id"]),
          title: str(c["title"]) ?? "",
          className: null,
          scale: c["scale"] === "twenty" || c["scale"] === "letters" ? c["scale"] : "percent",
          passMark: num(c["pass_mark"]),
          lines: [],
          attendance: num(c["attendance"]),
          comment: str(c["comment"]),
          outcome: str(c["outcome"]),
          teacher: null,
          publishedAt: str(c["published_at"]),
        })),
        nextReportBy: null,
        approvals: approvals.filter((a) => a["state"] === "waiting").map((a) => ({ id: id(a["id"]), title: "", price: 0, currency: "EUR", askedAt: String(a["created_at"] ?? "") })),
        attendance: attendance.map((a) => ({ on: "", mark: (["present", "absent", "excused", "late"].includes(String(a["mark"])) ? a["mark"] : "present") as "present", note: null, mine: false })),
        absenceNotes: notes.map((n) => ({ id: id(n["id"]), from: String(n["from_on"]), to: String(n["to_on"] ?? n["from_on"]), reason: String(n["reason"]), sentAt: String(n["created_at"] ?? ""), seenBy: n["seen_at"] == null ? null : "" })),
        // The invoices this guardian is billed for the student, with why access is paused (D38).
        invoices: (await myInvoices(client)).filter((i) => i.student === studentId),
        conversations: [],
        teacher: null,
      };
    },
    // The weekly summary (T18 s8, `lib/week.ts`): last week's classes, presence and released marks, as the ward's rows
    // read for the guardian. Hand-ins and work due are the course's rows (LA35): none until then.
    wardWeek: async (studentId, weekOfDay): Promise<WardWeek> => {
      const r = need(raw, ["LA10"]);
      const link = (await links(r)).following.find((l) => l.person.key === studentId && l.reaches);
      if (link === undefined) throw new DoorError(403, "PUBLIC_NOT_GUARDIAN", "No active link reaches this student.");
      const range = lastWeek(weekOfDay);
      const [attendance, grades] = await Promise.all([wardRows(r, "attendance", studentId), wardRows(r, "grades", studentId)]);
      const counts = weekOf(range, {
        sessions: attendance.flatMap((a) => (str(a["session_at"]) === null ? [] : [{ startsAt: String(a["session_at"]), cancelled: false }])),
        marks: attendance.flatMap((a) => (str(a["session_at"]) === null ? [] : [{ on: String(a["session_at"]), mark: String(a["mark"]) }])),
        handIns: [],
        open: [],
        grades: grades.map((g) => ({ title: "", mark: num(g["mark"]), outOf: null, released: true, gradedAt: str(g["graded_at"]) })),
      });
      return { student: { id: studentId, name: link.person.name ?? "", className: null, year: null }, from: range.from, to: range.to, ...counts, changes: [] };
    },
    // D21: a guardian's absence note for the student, stamped as theirs.
    sendAbsence: async (studentId, on, reason, note) => {
      const r = need(raw, ["LA10"]);
      const ref = await r.ref("absence_notes", "create");
      await r.send("POST", `/public/records/${ref}`, { values: { from_on: on, to_on: on, reason, ...(note.trim() === "" ? {} : { note: note.trim() }) } }, { "x-adminium-public-for": studentId });
      return { sentAt: new Date(now()).toISOString(), to: null };
    },
    // The guardian a minor asks to approve a purchase (S5, D39): one whose link to them is active and reaches them.
    guardian: async () => {
      if (raw === null) return null;
      const link = (await links(raw).catch(() => ({ following: [], followedBy: [] }))).followedBy.find((l) => l.reaches);
      return link === undefined ? null : { name: link.person.name ?? "" };
    },
    // D39: a guardian's yes or no to a minor's purchase. A yes makes the guardian's purchase for the student
    // (Adminium's, `issues.ts`): they pay it on the pay page, from their own session, and the course opens when paid.
    answerApproval: async (approvalId, approve) => {
      const r = need(raw, ["LA10"]);
      const ref = await r.ref("approvals", "update");
      const student = (await links(r)).following.find((l) => l.reaches)?.person.key;
      if (student === undefined) throw new DoorError(403, "PUBLIC_NOT_GUARDIAN", "No active link.");
      // The purchase is made by the app's rule, for nobody who is trying anything: it would be real, and so would its pay page.
      if (approve && (await client.payments.available().catch(() => null))?.test === true) throw new NotInTestMode();
      await r.send("PATCH", `/public/records/${ref}/${encodeURIComponent(approvalId)}`, { values: { state: approve ? "approved" : "refused" } }, { "x-adminium-public-for": student });
      if (!approve) return null;
      // The purchase is made after the save: asked for a little while, then paid on the pay page.
      for (let tries = 0; tries < 20; tries += 1) {
        const made = (await rows(client, "purchases")).find((p) => id(p["approval_id"]) === approvalId);
        // Not payable online right now (payments off): approved all the same; the school takes the payment another way.
        if (made !== undefined) return client.payments.start(await r.ref("purchases", "read"), id(made["id"])).then((started) => started.payUrl, () => null);
        await new Promise((done) => setTimeout(done, 500));
      }
      return null;
    },

    // S21 (LA6): the company's seats, the invitations out, and who took one (by address: the school shows no names).
    team: async (): Promise<TeamView | null> => {
      const seat = (await rows(client, "seats"))[0];
      if (seat === undefined) return null;
      const holders = (await rows(client, "seat_holders")).filter((h) => id(h["seat_id"]) === id(seat["id"]) && h["removed_at"] == null);
      return {
        company: str(seat["company"]) ?? "",
        course: "",
        seats: num(seat["count"]) ?? 0,
        holders: holders.filter((h) => h["accepted_at"] != null).map((h) => ({ id: id(h["id"]), name: str(h["email"]) ?? "", status: "not_started" as const })),
        invites: holders.filter((h) => h["accepted_at"] == null).map((h) => ({ id: id(h["id"]), email: str(h["email"]) ?? "", sent: String(h["invited_at"] ?? "") })),
      };
    },
    inviteSeat: async (email) => {
      const seat = (await rows(client, "seats"))[0];
      if (seat === undefined) throw new DoorError(404, "PUBLIC_REF_NOT_FOUND", "No seats.");
      await client.create("seat_holders", { seat_id: seat["id"], email: email.trim() });
    },
    removeSeat: async (holderId) => {
      const r = need(raw, ["LA6"]);
      await r.send("POST", `/public/seats/${await r.ref("seat_holders", "read")}/${encodeURIComponent(holderId)}/remove`, {});
    },

    // S8 (LA1–LA3): a lesson of a course the learner holds, its media by a signed link, their place and notes.
    lesson: async (lessonId): Promise<LessonView> => {
      // A visitor reads an open course's lessons and media with no sign-in (S2c); a learner, what they hold.
      const visitor = (await client.signedInAs()) === null;
      const lesson = await client.get<Row>(visitor ? "lessons#open" : "lessons", lessonId);
      const courseId = id(lesson["course_id"]);
      const mediaRef = visitor ? "lesson_media#open" : "lesson_media";
      const [held, outline, modules, media, mine, courses] = await Promise.all([
        rows(client, visitor ? "lessons#open" : "lessons"),
        rows(client, "lessons#outline"),
        rows(client, "modules"),
        rows(client, mediaRef).then((all) => all.filter((m) => id(m["lesson_id"]) === lessonId).sort(byPosition)),
        visitor ? Promise.resolve([] as Row[]) : rows(client, "progress"),
        rows(client, "courses"),
      ]);
      const done = new Set(mine.filter(isDone).map((p) => id(p["lesson_id"])));
      const open = new Set(held.map((l) => id(l["id"])));
      const all = (outline.length > 0 ? outline : held).filter((l) => id(l["course_id"]) === courseId).sort((a, b) => {
        const ma = num(modules.find((m) => id(m["id"]) === id(a["module_id"]))?.["position"]) ?? 0;
        const mb = num(modules.find((m) => id(m["id"]) === id(b["module_id"]))?.["position"]) ?? 0;
        return ma - mb || byPosition(a, b);
      });
      const at = all.findIndex((l) => id(l["id"]) === lessonId);
      const module = modules.find((m) => id(m["id"]) === id(lesson["module_id"]));
      const steps: LessonStep[] = all
        .filter((l) => id(l["module_id"]) === id(lesson["module_id"]))
        .map((l) => ({ id: id(l["id"]), title: str(l["title"]) ?? "", state: id(l["id"]) === lessonId ? "now" : done.has(id(l["id"])) ? "done" : open.has(id(l["id"])) ? "open" : "locked", opensAt: str(l["opens_at"]) }));
      const nextLocked = all.slice(at + 1).find((l) => !open.has(id(l["id"])));
      const link = async (row: Row | undefined) => (row === undefined || str(row["file"]) === null ? null : (await client.mediaLink(mediaRef, id(row["id"]), "file")).url);
      // The link as E4 keeps it, read again: only a known player's own address is ever framed.
      const embedOf = (m: Row) => (m["kind"] === "video_link" ? (videoLink(str(m["link"]) ?? "")?.embed ?? null) : null);
      const watched = media.filter((m) => m["kind"] === "video" || m["kind"] === "audio" || m["kind"] === "video_link");
      // A row whose film is still on its way does not hide the one the lesson has.
      const video = watched.find((m) => str(m["file"]) !== null || embedOf(m) !== null) ?? watched[0];
      const captions = media.filter((m) => m["kind"] === "captions" && str(m["file"]) !== null);
      // A film is played by Adminium's player, which asks for its links itself (a file's, or the video service's).
      const film: LessonFilm | null =
        video === undefined || video["kind"] !== "video" || str(video["file"]) === null
          ? null
          : { id: id(video["id"]), link: (mediaId) => client.mediaLink(mediaRef, mediaId, "file"), captions: captions.map((c) => ({ id: id(c["id"]), language: str(c["captions_language"]) ?? "en" })) };
      const progress = mine.find((p) => id(p["lesson_id"]) === lessonId);
      if (!visitor) void readAgain(lesson, progress);
      if (!visitor && nextLocked !== undefined) void keepDays(mine.filter((p) => id(p["course_id"]) === courseId));
      return {
        id: lessonId,
        courseId,
        courseTitle: str(courses.find((c) => id(c["id"]) === courseId)?.["title"]) ?? "",
        title: str(lesson["title"]) ?? "",
        body: str(lesson["body"]),
        module: { title: str(module?.["title"]) ?? "", position: num(module?.["position"]) ?? 1 },
        steps,
        nextLocked: nextLocked === undefined ? null : { module: str(modules.find((m) => id(m["id"]) === id(nextLocked["module_id"]))?.["title"]) ?? "", opensAt: str(nextLocked["opens_at"]) ?? "" },
        video: video === undefined ? null : { seconds: num(video["seconds"]), url: film !== null || video["kind"] === "video_link" ? null : ((await link(video)) ?? str(video["link"])), captions: str(captions[0]?.["captions_language"]), film, embed: embedOf(video) },
        files: await Promise.all(media.filter((m) => m["kind"] === "file").map(async (m) => ({ name: str(m["file"])?.split("/").pop() ?? "", url: await link(m) }))),
        transcript: null,
        position: num(progress?.["position"]) ?? 0,
        done: progress !== undefined && isDone(progress),
        finish: finishWord(lesson["finish"]),
        ticked: finishWord(lesson["finish"]) === "tick" && progress?.["marked_done_at"] != null,
        lacksLength: finishWord(lesson["finish"]) === "watch" && num(lesson["minutes"]) === null,
        opensAt: str(lesson["opens_at"]),
        needs: null,
        previousId: at > 0 ? id(all[at - 1]!["id"]) : null,
        nextId: at >= 0 && at + 1 < all.length && open.has(id(all[at + 1]!["id"])) ? id(all[at + 1]!["id"]) : null,
      };
    },
    // The resume place and the time on it (D46): the time is asked for, and the server keeps no more than what passed
    // since it last counted (LA48); it stamps completion from that.
    savePosition: async (lessonId, seconds) => {
      const at = Math.max(0, Math.min(86_400, Math.round(seconds)));
      return isDone(await keep(lessonId, await progressOf(lessonId), (row) => ({ position: at, seconds: Math.max(num(row?.["seconds"]) ?? 0, at), seen_at: new Date(now()).toISOString() })));
    },
    // A film on another site tells its place to nobody: the time it was open on the page counts, and the server keeps
    // no more of it than what passed.
    addTime: async (lessonId, seconds) => {
      const more = Math.max(0, Math.round(seconds));
      return isDone(await keep(lessonId, await progressOf(lessonId), (row) => ({ seconds: Math.min(86_400, (num(row?.["seconds"]) ?? 0) + more), seen_at: new Date(now()).toISOString() })));
    },
    markDone: async (lessonId, isDone) => {
      const stamp = isDone ? new Date(now()).toISOString() : null;
      await keep(lessonId, await progressOf(lessonId), () => ({ marked_done_at: stamp }));
    },
    notes: async (lessonId): Promise<LessonNote[]> =>
      (await rows(client, "notes"))
        .filter((n) => id(n["lesson_id"]) === lessonId && n["removed_at"] == null)
        .sort((a, b) => (num(a["at_second"]) ?? 0) - (num(b["at_second"]) ?? 0))
        .map((n) => ({ id: id(n["id"]), atSecond: num(n["at_second"]), body: str(n["body"]) ?? "" })),
    addNote: async (lessonId, atSecond, body) => {
      await client.create("notes", { lesson_id: lessonId, ...(atSecond === null ? {} : { at_second: atSecond }), body });
    },
    editNote: async (noteId, body) => {
      await client.update("notes", noteId, { body });
    },
    deleteNote: async (noteId) => {
      await client.update("notes", noteId, { removed_at: new Date(now()).toISOString() });
    },

    // S7b/S7c, S15 (LA1): the sessions of the learner's classes in a window. A course's work waits on its own doors.
    agenda: async (from, to): Promise<Agenda> => {
      const [sessions, classes] = await Promise.all([rows(client, "sessions"), rows(client, "classes").catch(() => [] as Row[])]);
      const items: AgendaItem[] = sessions
        .filter((s) => String(s["starts_at"]) >= from && String(s["starts_at"]).slice(0, 10) <= to.slice(0, 10) && s["state"] !== "cancelled")
        .sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])))
        .map((s) => ({
          kind: "session",
          id: id(s["id"]),
          courseId: id(s["course_id"]),
          className: str(s["title"]) ?? str(classes.find((c) => id(c["id"]) === id(s["class_id"]))?.["name"]) ?? "",
          n: num(s["n"]) ?? 0,
          startsAt: String(s["starts_at"]),
          endsAt: String(s["ends_at"]),
          recorded: s["recorded"] === true,
          online: str(s["meeting_link"]) !== null,
          room: null,
        }));
      // S7's notices: the announcements sent to a course they hold or a class they are in, newest first (T14).
      // Held entries the key never advertises: the course's and the class's, named as their neighbours are.
      const course = typeof client.config !== "function" ? null : await client.config().then((c) => refFor(c.refs, "announcements", "read"), () => null);
      const refs = course === null ? [] : [course, `${course}_2`];
      const sent = (await Promise.all(refs.map((r) => rows(client, r).catch(() => [] as Row[])))).flat();
      const notices = sent
        .filter((a) => typeof a["sent_at"] === "string")
        .sort((a, b) => String(b["sent_at"]).localeCompare(String(a["sent_at"])))
        .slice(0, 10)
        .map((a) => ({ from: str(a["title"]) ?? "", body: str(a["body"]) ?? "", at: String(a["sent_at"]) }));
      return { items, changes: [], notices, copyTo: null };
    },
    // S16 (LA1, LA20): the session, and whether the learner marked themself present by its code.
    liveSession: async (sessionId): Promise<LiveSession> => {
      const s = await client.get<Row>("sessions", sessionId);
      const present = (await rows(client, "attendance")).some((a) => id(a["session_id"]) === sessionId && (a["mark"] === "present" || a["mark"] === "late"));
      return {
        id: sessionId,
        n: num(s["n"]) ?? 0,
        className: str(s["title"]) ?? "",
        startsAt: String(s["starts_at"]),
        endsAt: String(s["ends_at"]),
        recorded: s["recorded"] === true,
        keepDays: null,
        meetingLink: str(s["meeting_link"]),
        agenda: [],
        quiz: null,
        materials: [],
        recording: null,
        present,
      };
    },
    // "I'm here" (LA20): the code the teacher shows; a wrong or closed one is no.
    sendSessionCode: async (sessionId, code) => {
      const r = need(raw, ["LA20"]);
      try {
        await r.send("POST", `/public/records/${await r.ref("attendance#code", "create")}`, { values: { session_id: sessionId } }, { "x-adminium-code": code.replace(/\s/g, "") });
        return true;
      } catch (error) {
        if (error instanceof DoorError && ["PUBLIC_CODE_WRONG", "PUBLIC_CODE_EXPIRED"].includes(error.code)) return false;
        throw error;
      }
    },
  };
}
