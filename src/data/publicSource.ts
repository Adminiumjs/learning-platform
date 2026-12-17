/**
 * The port over the public client, on the school's browser key (connected and
 * hosted builds). Each read and write goes through an entry of
 * `src/manifest/public.ts`; a door that waits (`doors.ts`) throws `WaitingDoor`.
 */
import { PublicApiError, type PublicClient } from "@adminiumjs/public-client";

import { catalogueOf, type Row } from "./catalogue.ts";
import { schoolOf } from "./schoolRow.ts";
import { SignInError, WaitingDoor, type Application, type CodeResult, type Conversation, type Holding, type EnrolDone, type LearnerPort, type Me, type MyMembership } from "./port.ts";

/** At most this many pages of one list: a catalogue is a school's, never a marketplace's. */
const MOST_PAGES = 20;

/** Every row of a list, page by page (by cursor where the entry pages so, else by offset). */
export async function listAll(client: Pick<PublicClient, "list">, ref: string): Promise<Row[]> {
  const out: Row[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < MOST_PAGES; n += 1) {
    const page = await client.list<Row>(ref, cursor === undefined ? { offset: out.length } : { cursor });
    out.push(...page.data);
    if (typeof page.cursor?.next === "string") {
      cursor = page.cursor.next;
      continue;
    }
    const p = page.page;
    if (p === undefined || page.data.length === 0) break;
    if (p.total !== null ? out.length < p.total : page.data.length === p.limit) continue;
    break;
  }
  return out;
}

const byNewest = (a: Row, b: Row) => String(b["created_at"] ?? "").localeCompare(String(a["created_at"] ?? ""));

/** A sign-in refusal, in the screen's words. */
export function problemOf(error: unknown): SignInError {
  if (error instanceof SignInError) return error;
  if (!(error instanceof PublicApiError)) return new SignInError("other");
  if (error.elsewhere !== null) return new SignInError("elsewhere", error.elsewhere.home);
  switch (error.code) {
    case "PUBLIC_CODE_TOO_SOON":
      return new SignInError("too-soon");
    case "PUBLIC_CODE_UNAVAILABLE":
      return new SignInError("no-mail");
    case "PUBLIC_CODE_LOCKED":
    case "PUBLIC_CLAIM_LOCKED":
    case "PUBLIC_CODE_LIMIT":
    case "PUBLIC_RATE_LIMITED":
      return new SignInError("locked");
    case "PUBLIC_CODE_EXPIRED":
      return new SignInError("expired");
    case "PUBLIC_CODE_WRONG":
      return new SignInError("wrong");
    case "PUBLIC_NETWORK_UNAVAILABLE":
      return new SignInError("offline");
    default:
      return new SignInError("other");
  }
}

const rethrow = (error: unknown): never => {
  throw problemOf(error);
};

/** A door that waits on LA1. */
const wait1 = async (): Promise<never> => {
  throw new WaitingDoor(["LA1"]);
};

/** A door that waits on LA4 (quiz attempts on the server's clock). */
const wait4 = async (): Promise<never> => {
  throw new WaitingDoor(["LA4"]);
};

export function publicSource(client: PublicClient): LearnerPort {
  return {
    source: "public",
    school: async () => {
      const { data } = await client.list("settings", { limit: 1 });
      return schoolOf(data[0] ?? {});
    },
    // The public config names no modules yet (LA29): the visitor's and the creator's menus only.
    modules: async () => null,
    me: async (): Promise<Me | null> => {
      const who = await client.signedInAs();
      if (who === null) return null;
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const row = data[0];
      if (row === undefined) return null;
      return {
        id: String(row["id"]),
        name: typeof row["name"] === "string" ? row["name"] : null,
        email: who.email,
        language: typeof row["language"] === "string" ? row["language"] : null,
        ageConfirmed: row["age_confirmed"] === true,
        minor: row["minor"] === true,
        // Read from the learner's classes in slice 3 (the school's menus wait on LA29 anyway).
        inSchool: false,
      };
    },
    requestLink: async (email, lang) => {
      await client.requestLink({ email: email.trim(), lang }).catch(rethrow);
    },
    verifyCode: async (email, code): Promise<CodeResult> => {
      const result = await client.verifyLinkCode({ email: email.trim(), code: code.replace(/\s/g, "") }).catch(rethrow);
      return result.ok ? { ok: true } : { ok: false, triesLeft: result.triesLeft };
    },
    openLink: async (token) => (await client.openLink(token).catch(rethrow)) !== false,
    confirmAge: async () => {
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const id = data[0]?.["id"];
      if (id === undefined) throw new SignInError("other");
      await client.update("people", String(id), { age_confirmed: true });
    },
    signOut: () => client.signOut(),
    signOutEverywhere: () => client.signOutEverywhere(),
    keepSignedIn: async () => {
      throw new WaitingDoor(["LA13"]);
    },

    catalogue: async () => {
      const refs = ["courses", "offers", "offer_courses", "membership_plans", "plan_courses", "programmes", "programme_courses", "terms", "year_levels", "term_breaks"] as const;
      const lists = await Promise.all(refs.map((ref) => listAll(client, ref)));
      const [courses, offers, offer_courses, membership_plans, plan_courses, programmes, programme_courses, terms, year_levels, term_breaks] = lists as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
      return catalogueOf({ courses, offers, offer_courses, membership_plans, plan_courses, programmes, programme_courses, terms, year_levels, term_breaks });
    },
    // A published course's outline is a list's children, which a visitor can't read yet (LA24).
    outline: async () => {
      throw new WaitingDoor(["LA24"]);
    },
    holdings: async (): Promise<Holding[]> => {
      if ((await client.signedInAs()) === null) return [];
      return (await listAll(client, "enrolments")).map((e) => ({
        courseId: String(e["course_id"]),
        way: e["way"] as Holding["way"],
        state: e["state"] as Holding["state"],
        lessonsDone: typeof e["lessons_done"] === "number" ? e["lessons_done"] : null,
        lessonsOf: typeof e["lessons_of"] === "number" ? e["lessons_of"] : null,
      }));
    },
    saved: async () => {
      if ((await client.signedInAs()) === null) return [];
      return (await listAll(client, "saved_courses"))
        .filter((r) => r["saved"] === true)
        .sort(byNewest)
        .map((r) => String(r["course_id"]));
    },
    // One row per course: unsaving clears `saved`, saving again sets it on the same row (`access.ts`).
    setSaved: async (courseId, on) => {
      const row = (await listAll(client, "saved_courses")).find((r) => String(r["course_id"]) === courseId);
      if (row !== undefined) await client.update("saved_courses", String(row["id"]), { saved: on });
      else if (on) await client.create("saved_courses", { course_id: courseId, saved: true });
    },
    applications: async (): Promise<Application[]> => {
      if ((await client.signedInAs()) === null) return [];
      return (await listAll(client, "applications")).map((a) => ({
        programmeId: String(a["programme_id"]),
        termId: a["term_id"] === null || a["term_id"] === undefined ? null : String(a["term_id"]),
        state: String(a["state"]),
      }));
    },
    apply: async (programmeId, termId) => {
      await client.create("applications", { programme_id: programmeId, ...(termId === null ? {} : { term_id: termId }) });
    },

    now: () => Date.now(),
    joinOnline: async () => (await client.memberships.available()).ways.provider,
    // A plan's key is its row's (`membership_plans.id`). The credits a period has left are the app's unlocks, not readable yet (LA1).
    memberships: async (): Promise<MyMembership[]> => {
      if ((await client.signedInAs()) === null) return [];
      return (await client.memberships.mine()).memberships.map((m) => ({
        id: m.id,
        planId: m.plan,
        current: m.current,
        ending: m.status === "cancelling",
        paidThrough: m.paidThrough,
        endsAt: m.endsAt,
        creditsLeft: null,
      }));
    },
    joinPlan: async (planId, lang) => {
      const started = await client.memberships.start({ plan: planId, way: "provider", locale: lang });
      return started.next === "page" ? started.url : null;
    },
    // Whether a class is full is a course's child (its class and enrolments), which a visitor can't read yet (LA24).
    places: async () => null,
    joinWaitingList: async (courseId, classId) => {
      await client.create("waiting_list", { course_id: courseId, class_id: classId });
    },
    guardian: async () => null,
    certificates: async () => {
      if ((await client.signedInAs()) === null) return [];
      return (await listAll(client, "certificates")).map((c) => ({
        courseId: c["course_id"] === null || c["course_id"] === undefined ? null : String(c["course_id"]),
        title: typeof c["title"] === "string" ? c["title"] : "",
        issuedOn: String(c["issued_on"] ?? ""),
        code: typeof c["code"] === "string" ? c["code"] : null,
        revoked: c["revoked_at"] !== null && c["revoked_at"] !== undefined,
      }));
    },
    // A class's sessions, a course's work and a class's notices are rows a learner reads because they hold a place (LA1).
    agenda: async () => {
      throw new WaitingDoor(["LA1"]);
    },
    liveSession: async () => {
      throw new WaitingDoor(["LA1", "LA3"]);
    },
    sendSessionCode: async () => {
      throw new WaitingDoor(["LA1"]);
    },
    askLive: async () => {
      throw new WaitingDoor(["LA1"]);
    },
    calendarFeed: async () => {
      throw new WaitingDoor(["LA7"]);
    },
    resetCalendarFeed: async () => {
      throw new WaitingDoor(["LA7"]);
    },
    // A lesson, its progress and notes, a course's posts and rooms are rows a learner reads because they hold the course (LA1; the media LA3).
    lesson: async () => {
      throw new WaitingDoor(["LA1", "LA3"]);
    },
    savePosition: wait1,
    markDone: wait1,
    notes: wait1,
    addNote: wait1,
    editNote: wait1,
    deleteNote: wait1,
    posts: wait1,
    ask: wait1,
    reply: wait1,
    report: wait1,
    rooms: wait1,
    postToRoom: wait1,
    // Messages with the school are the learner's own rows: served today.
    conversations: async (): Promise<Conversation[]> => {
      if ((await client.signedInAs()) === null) return [];
      const [conversations, messages] = await Promise.all([listAll(client, "conversations"), listAll(client, "conversation_messages")]);
      return conversations
        .map((c) => {
          const own = messages.filter((m) => String(m["conversation_id"]) === String(c["id"])).sort((a, b) => String(a["created_at"]).localeCompare(String(b["created_at"])));
          return {
            id: String(c["id"]),
            subject: typeof c["subject"] === "string" ? c["subject"] : "",
            // Staff are named by their sign-in, which the public side never reads: the school speaks as one.
            with: null,
            open: c["state"] !== "closed",
            copiesGuardian: c["copies_guardian"] === true,
            messages: own.map((m) => ({ id: String(m["id"]), mine: m["from"] !== "staff", by: null, body: typeof m["body"] === "string" ? m["body"] : "", at: String(m["created_at"] ?? ""), read: m["read_at"] != null })),
          };
        })
        .sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));
    },
    sendMessage: async (conversationId, body) => {
      await client.create("conversation_messages", { conversation_id: conversationId, body });
    },
    startConversation: async (subject, courseId, body) => {
      const made = await client.create<Row>("conversations", { subject, ...(courseId === null ? {} : { course_id: courseId }) });
      const id = String(made["id"] ?? "");
      await client.create("conversation_messages", { conversation_id: id, body });
      return id;
    },
    // Work: the assignment's row, its rubric and the learner's draft are LA1's; a quiz's questions, clock and score LA4's.
    workList: wait1,
    work: wait1,
    saveDraft: wait1,
    handIn: wait1,
    askExtension: async (assignmentId, until) => {
      await client.create("extensions", { assignment_id: assignmentId, until });
    },
    // The paragraphs are served (`peer_assignments`), but not the work's title or rubric, nor sending feedback: LA1.
    peerReview: wait1,
    sendFeedback: wait1,
    quiz: wait4,
    startAttempt: wait4,
    saveAnswer: wait4,
    handInAttempt: wait4,
    enrol: async (req): Promise<EnrolDone> => {
      throw new WaitingDoor(req.way === "buy" ? ["LA16"] : req.way === "guardian" ? ["LA10"] : ["LA1"]);
    },
  };
}
