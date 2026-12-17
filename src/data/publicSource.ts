/**
 * The port over the public client, on the school's browser key (connected and
 * hosted builds). Each read and write goes through an entry of
 * `src/manifest/public.ts`; a door that waits (`doors.ts`) throws `WaitingDoor`.
 */
import { PublicApiError, type PublicClient } from "@adminiumjs/public-client";

import { catalogueOf, type GradeScale, type Row } from "./catalogue.ts";
import type { CertificateCheck, CourseGrades, PurchaseView, ReferralsView, ReportCardView, WithdrawalView } from "./port.ts";
import { schoolOf } from "./schoolRow.ts";
import { written } from "@adminiumjs/legal-kit";
import type { LegalShelf } from "./port.ts";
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

const strOf = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const decOf = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const numOf = (v: unknown): number => decOf(v) ?? 0;
const scaleOf = (v: unknown): GradeScale => (v === "twenty" || v === "letters" ? v : "percent");

/** A door that waits on LA10 (guardians). */
const wait10 = async (): Promise<never> => {
  throw new WaitingDoor(["LA10"]);
};

/** The 14 days to withdraw from a purchase not started (D55). */
const WITHDRAW_DAYS = 14;

/** A purchase row as S20m lists it. */
export function purchaseOf(p: Row, offer: Row | undefined, certs: readonly Row[], withdrawn: ReadonlySet<string>, now: number, payments: readonly Row[] = []): PurchaseView {
  const paid = payments.filter((x) => String(x["purchase_id"]) === String(p["id"])).sort((a, b) => String(b["paid_at"]).localeCompare(String(a["paid_at"])))[0];
  const boughtAt = String(p["created_at"]);
  const courseId = offer?.["course_id"] == null ? null : String(offer["course_id"]);
  const end = new Date(boughtAt).getTime() + WITHDRAW_DAYS * 86_400_000;
  const open = p["start_now"] == null && !withdrawn.has(String(p["id"])) && p["state"] !== "refunded" && end > now;
  return {
    id: String(p["id"]),
    title: strOf(offer?.["title"]) ?? "",
    courseId,
    kind: String(p["kind"] ?? ""),
    boughtAt,
    price: numOf(p["price"]),
    currency: strOf(p["currency"]) ?? "EUR",
    parts: numOf(p["parts"]) || 1,
    partsPaid: numOf(p["parts_paid"]),
    lastPaid: paid === undefined ? null : { amount: numOf(paid["amount"]), on: String(paid["paid_at"]) },
    nextPartOn: null,
    until: null,
    refundRule: strOf(p["refund_rule"]),
    finished: courseId !== null && certs.some((c) => String(c["course_id"]) === courseId),
    withdrawUntil: open ? new Date(end).toISOString() : null,
    startNow: strOf(p["start_now"]),
  };
}

/** A withdrawal row as S20s draws it. */
export function withdrawalOf(w: Row, title: string): WithdrawalView {
  return {
    id: String(w["id"]),
    purchaseId: String(w["purchase_id"]),
    title,
    receivedAt: String(w["received_at"]),
    refundBy: String(w["refund_by"]),
    kind: String(w["kind"]),
    sessionsHad: decOf(w["sessions_had"]),
    sessionsOf: decOf(w["sessions_of"]),
    kept: numOf(w["kept"]),
    refund: numOf(w["refund"]),
    refundedAt: strOf(w["refunded_at"]),
    state: w["state"] === "refunded" ? "refunded" : w["state"] === "refused" ? "refused" : "received",
  };
}

/** The address a referral link opens (`/r/<code>`, under this build's base). */
export function referralLink(code: string): string {
  if (typeof location === "undefined") return `/r/${code}`;
  return `${location.origin}/r/${code}`;
}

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
        certificateName: row["certificate_name"] === "full" ? "full" : "initials",
        // Read from the learner's classes in slice 3 (the school's menus wait on LA29 anyway).
        inSchool: false,
        // A guardian session is LA10's (D45): no public entry reads a guardian's links yet.
        guards: false,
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
        renewsAt: m.renewsAt,
        cancelTakesAt: m.cancelTakesAt,
        nextPlanId: m.nextPlan,
        can: { cancel: m.actions.includes("cancel"), undo: m.actions.includes("undo-cancel"), change: m.actions.includes("change"), manage: m.actions.includes("manage") },
      }));
    },
    cancelMembership: async (id, lang) => (await client.memberships.cancel(id, { locale: lang })).url,
    undoCancel: async (id) => (await client.memberships.undoCancel(id)).url,
    changePlan: async (id, planId) => (await client.memberships.change(id, planId, "renewal")).url,
    manageCard: async (id, lang) => (await client.memberships.manage(id, { locale: lang })).url,

    // Account (slice 7): details, purchases, withdrawals and referrals are served; the rest waits.
    saveDetails: async (name, language) => {
      const { data } = await client.list<Record<string, unknown>>("people", { limit: 1 });
      const id = data[0]?.["id"];
      if (id === undefined) throw new SignInError("other");
      await client.update("people", String(id), { name: name.trim(), language });
    },
    guardianLinks: wait10,
    answerGuardian: wait10,
    endGuardian: wait10,
    devices: async () => {
      throw new WaitingDoor(["LA13"]);
    },
    myData: async () => {
      throw new WaitingDoor(["LA25"]);
    },
    forgetMe: async () => {
      await client.forgetMe();
    },
    purchases: async (): Promise<PurchaseView[]> => {
      const [rows, offers, certs, payments] = await Promise.all([listAll(client, "purchases"), listAll(client, "offers"), listAll(client, "certificates").catch(() => [] as Row[]), listAll(client, "payments")]);
      const taken = new Set((await listAll(client, "withdrawals")).map((w) => String(w["purchase_id"])));
      // Oldest first, as P5 S20m lists them.
      return rows.sort((a, b) => byNewest(b, a)).map((p) => purchaseOf(p, offers.find((o) => String(o["id"]) === String(p["offer_id"])), certs, taken, Date.now(), payments));
    },
    withdrawals: async (): Promise<WithdrawalView[]> => {
      const [rows, purchases, offers] = await Promise.all([listAll(client, "withdrawals"), listAll(client, "purchases"), listAll(client, "offers")]);
      return rows.sort(byNewest).map((w) => {
        const p = purchases.find((x) => String(x["id"]) === String(w["purchase_id"]));
        return withdrawalOf(w, strOf(offers.find((o) => String(o["id"]) === String(p?.["offer_id"]))?.["title"]) ?? "");
      });
    },
    withdraw: async () => {
      throw new WaitingDoor(["LA26"]);
    },
    invoices: async () => {
      throw new WaitingDoor(["invoices"]);
    },
    referrer: async () => {
      throw new WaitingDoor(["LA16"]);
    },
    legal: async () => {
      const l = await client.legal();
      const texts: LegalShelf["texts"] = {};
      for (const [from, to] of [["legal_notice", "notice"], ["privacy", "privacy"], ["terms", "terms"], ["withdrawal_info", "withdrawal"]] as const) {
        const x = l.texts[from];
        if (x !== undefined && written(x.body)) texts[to] = { body: x.body, language: x.language ?? null };
      }
      return { version: l.version, publishedAt: l.publishedAt, texts };
    },
    accountRoles: async () => ({ team: false, affiliate: (await listAll(client, "affiliates")).some((a) => a["state"] === "active") }),
    team: async () => {
      throw new WaitingDoor(["LA6"]);
    },
    inviteSeat: async () => {
      throw new WaitingDoor(["LA6"]);
    },
    removeSeat: async () => {
      throw new WaitingDoor(["LA6"]);
    },
    referrals: async (): Promise<ReferralsView | null> => {
      const aff = (await listAll(client, "affiliates")).find((a) => a["state"] === "active");
      if (aff === undefined) return null;
      const lines = await listAll(client, "referrals");
      return {
        link: referralLink(String(aff["code"])),
        // The amount is a payee line of the ledger, staff-only: the sample draws it.
        lines: lines
          .filter((r) => r["state"] !== "clicked")
          .sort(byNewest)
          .map((r) => ({ id: String(r["id"]), on: String(r["created_at"]), own: r["state"] === "refused", title: null, amount: null, payableFrom: strOf(r["payable_at"]), why: strOf(r["refused_why"]) })),
        taxGiven: aff["tax_data_at"] != null,
      };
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
    // Guardians (slice 8): every door waits on LA10.
    wards: wait10,
    ward: wait10,
    wardWeek: wait10,
    answerApproval: wait10,
    sendAbsence: wait10,
    invitation: wait10,
    proveInviteEmail: wait10,
    checkInviteCode: wait10,
    // Results (slice 6): the learner's released marks with their items and categories, and their report cards, are served.
    grades: async (): Promise<CourseGrades[]> => {
      const [grades, items, cats, courses] = await Promise.all([listAll(client, "grades"), listAll(client, "grade_items"), listAll(client, "grade_categories"), listAll(client, "courses")]);
      const ids = [...new Set(items.map((i) => String(i["course_id"])))];
      return ids.map((courseId) => {
        const course = courses.find((c) => String(c["id"]) === courseId);
        const mineCats = cats.filter((c) => String(c["course_id"]) === courseId).sort((x, y) => numOf(x["position"]) - numOf(y["position"]));
        return {
          courseId,
          title: strOf(course?.["title"]) ?? "",
          scale: scaleOf(course?.["grade_scale"]),
          passMark: decOf(course?.["pass_mark"]),
          categories: mineCats.map((c) => ({ name: strOf(c["name"]) ?? "", weight: decOf(c["weight"]) })),
          // Only marked items are reachable (through their grade): an item not marked yet is not listed here.
          items: items
            .filter((i) => String(i["course_id"]) === courseId)
            .sort((x, y) => numOf(x["position"]) - numOf(y["position"]))
            .map((i) => {
              const g = grades.find((x) => String(x["grade_item_id"]) === String(i["id"]));
              return { id: String(i["id"]), title: strOf(i["title"]) ?? "", category: strOf(mineCats.find((c) => String(c["id"]) === String(i["category_id"]))?.["name"]), mark: decOf(g?.["mark"]), outOf: decOf(i["out_of"]), comment: strOf(g?.["comment"]) };
            }),
          waiting: [],
        };
      });
    },
    reportCards: async (): Promise<ReportCardView[]> => {
      const [cards, lines] = await Promise.all([listAll(client, "report_cards"), listAll(client, "report_card_lines")]);
      return cards
        .sort((x, y) => String(y["published_at"]).localeCompare(String(x["published_at"])))
        .map((r) => ({
          id: String(r["id"]),
          title: strOf(r["title"]) ?? "",
          className: null,
          scale: scaleOf(r["scale"]),
          passMark: decOf(r["pass_mark"]),
          lines: lines
            .filter((l) => String(l["report_card_id"]) === String(r["id"]))
            .sort((x, y) => numOf(x["position"]) - numOf(y["position"]))
            .map((l) => ({ area: strOf(l["area"]) ?? "", mark: decOf(l["mark"]), comment: strOf(l["comment"]) })),
          attendance: decOf(r["attendance"]),
          comment: strOf(r["comment"]),
          outcome: strOf(r["outcome"]),
          teacher: null,
          publishedAt: strOf(r["published_at"]),
        }));
    },
    // S22: the code unlocks one certificate for anyone; the name waits on its formula column (D53).
    checkCertificate: async (code): Promise<CertificateCheck | null> => {
      const { data } = await client.list("certificates", { code: code.trim().toUpperCase(), limit: 1 });
      const c = (data as Row[])[0];
      if (c === undefined) return null;
      const course = c["course_id"] == null ? undefined : (await listAll(client, "courses")).find((x) => String(x["id"]) === String(c["course_id"]));
      return { title: strOf(c["title"]) ?? "", courseTitle: strOf(course?.["title"]), issuedOn: String(c["issued_on"]), expiresOn: strOf(c["expires_on"]), revokedAt: strOf(c["revoked_at"]), name: null, initials: false };
    },
    certificates: async () => {
      if ((await client.signedInAs()) === null) return [];
      return (await listAll(client, "certificates")).map((c) => ({
        courseId: c["course_id"] === null || c["course_id"] === undefined ? null : String(c["course_id"]),
        title: typeof c["title"] === "string" ? c["title"] : "",
        issuedOn: String(c["issued_on"] ?? ""),
        code: typeof c["code"] === "string" ? c["code"] : null,
        revoked: c["revoked_at"] !== null && c["revoked_at"] !== undefined,
        expiresOn: strOf(c["expires_on"]),
        revokedAt: strOf(c["revoked_at"]),
        revokedReason: strOf(c["revoked_reason"]),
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
