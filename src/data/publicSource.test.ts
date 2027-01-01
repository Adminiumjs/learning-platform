import { PublicApiError, type PublicClient } from "@adminiumjs/public-client";
import { describe, expect, it } from "vitest";

import type { RawDoors } from "./doors.ts";
import { NotInTestMode, SignInError, TooMany, WaitingDoor } from "./port.ts";
import { listAll, planNamed, problemOf, publicSource } from "./publicSource.ts";

/** A client that answers what S6 asks, and nothing else. */
function fakeClient(over: Partial<PublicClient> = {}): PublicClient {
  const base: Partial<PublicClient> = {
    list: (async (ref: string) => ({
      data: ref === "settings" ? [{ school_name: "Tessera Languages", zone: "Europe/Lisbon", currency: "EUR", minimum_age: 16 }] : [{ id: 7, name: "Aylin Demir", age_confirmed: false, minor: false }],
    })) as PublicClient["list"],
    signedInAs: async () => ({ level: "verified", surface: "main", email: "aylin.demir@example.com" }),
    requestLink: async () => ({}) as never,
    verifyLinkCode: async ({ code }) => (code === "482917" ? { ok: true, level: "verified", expiresAt: 0, ended: false } : { ok: false, triesLeft: 3 }),
    openLink: async () => false,
    update: (async () => ({})) as PublicClient["update"],
  };
  return { ...base, ...over } as PublicClient;
}

describe("the public source", () => {
  it("reads the school from its settings row", async () => {
    const school = await publicSource(fakeClient()).school();
    expect(school.name).toBe("Tessera Languages");
    expect(school.minimumAge).toBe(16);
  });
  it("can't say which modules are on until LA29: null, so the creator's menus", async () => {
    expect(await publicSource(fakeClient()).modules()).toBeNull();
  });
  it("reads the learner from their own people row, with the address the session proved", async () => {
    const me = await publicSource(fakeClient()).me();
    expect(me).toMatchObject({ id: "7", name: "Aylin Demir", email: "aylin.demir@example.com", ageConfirmed: false });
  });
  it("nobody signed in is null", async () => {
    expect(await publicSource(fakeClient({ signedInAs: async () => null })).me()).toBeNull();
  });
  it("a new enrolment, its lessons not counted, is no finished course", async () => {
    const row = { course_id: 3, way: "paid", state: "active", lessons_done: 0 };
    const held = (lessons_of: number) => publicSource(fakeClient({ list: (async (ref: string) => ({ data: ref === "enrolments" ? [{ ...row, lessons_of }] : [] })) as unknown as PublicClient["list"] })).holdings();
    expect(await held(0)).toEqual([{ courseId: "3", way: "paid", state: "active", lessonsDone: 0, lessonsOf: null, finishedAt: null }]);
    expect(await held(12)).toMatchObject([{ lessonsOf: 12 }]);
  });
  it("passes a code without its spaces, and a wrong one's tries", async () => {
    const port = publicSource(fakeClient());
    expect(await port.verifyCode("a@example.com", "482 917")).toEqual({ ok: true });
    expect(await port.verifyCode("a@example.com", "111111")).toEqual({ ok: false, triesLeft: 3 });
  });
  // The entry a person signs in by is read only; their own details go through the second one on the same table.
  it("writes the age answer, and the name with the language, each to its entry that may be written", async () => {
    const calls: unknown[] = [];
    const refs = { learning_platform_people_claimed: { actions: ["read"], expose: ["id", "name", "minor"] }, learning_platform_people_verified: { actions: ["update"], expose: ["id", "age_confirmed"] }, learning_platform_people_verified_2: { actions: ["update"], expose: ["id", "name"] } };
    const port = publicSource(fakeClient({ config: (async () => ({ refs })) as unknown as PublicClient["config"], update: (async (...args: unknown[]) => calls.push(args)) as unknown as PublicClient["update"] }));
    await port.confirmAge("adult");
    await port.saveDetails(" Aylin Demir ", "de-DE");
    await port.saveDetails("Aylin Demir", null);
    expect(calls).toEqual([["learning_platform_people_verified", "7", { age_confirmed: true }], ["learning_platform_people_verified_2", "7", { name: "Aylin Demir", language: "de-DE" }], ["learning_platform_people_verified_2", "7", { name: "Aylin Demir" }]]);
  });
  it("keep me signed in (LA13): asked before the code is checked, sent with it", async () => {
    const sent: unknown[] = [];
    const port = publicSource(fakeClient({ verifyLinkCode: (async (input: unknown) => (sent.push(input), { ok: true, level: "verified", expiresAt: 0, ended: false })) as PublicClient["verifyLinkCode"] }));
    await port.verifyCode("a@example.com", "482917");
    await port.keepSignedIn(true);
    await port.verifyCode("a@example.com", "482917");
    expect(sent).toEqual([{ email: "a@example.com", code: "482917" }, { email: "a@example.com", code: "482917", remember: true }]);
  });
  it("names each refusal in the screen's words", () => {
    const err = (code: string) => new PublicApiError(code as never, 429, code);
    expect(problemOf(err("PUBLIC_CODE_TOO_SOON")).problem).toBe("too-soon");
    expect(problemOf(err("PUBLIC_CLAIM_LOCKED")).problem).toBe("locked");
    expect(problemOf(err("PUBLIC_CODE_UNAVAILABLE")).problem).toBe("no-mail");
    expect(problemOf(new Error("x")).problem).toBe("other");
    expect(problemOf(new SignInError("expired")).problem).toBe("expired");
  });
});

describe("the public source's catalogue (slice 1)", () => {
  it("pages a list by offset until its total", async () => {
    const all = Array.from({ length: 5 }, (_, i) => ({ id: i }));
    const list = (async (_ref: string, o?: { offset?: number }) => {
      const at = o?.offset ?? 0;
      return { data: all.slice(at, at + 2), page: { limit: 2, offset: at, total: 5 } };
    }) as PublicClient["list"];
    expect(await listAll({ list }, "courses")).toEqual(all);
  });
  it("pages a list by cursor where the entry pages so", async () => {
    const list = (async (_ref: string, o?: { cursor?: string }) =>
      o?.cursor === undefined ? { data: [{ id: 1 }], cursor: { next: "n" } } : { data: [{ id: 2 }], cursor: { next: null } }) as PublicClient["list"];
    expect(await listAll({ list }, "courses")).toEqual([{ id: 1 }, { id: 2 }]);
  });
  it("reads a published course's outline (LA24): its modules in order, each with its lesson titles", async () => {
    const list = (async (ref: string) => ({
      data:
        ref === "modules"
          ? [{ id: 2, course_id: 1, title: "Second", position: 2 }, { id: 1, course_id: 1, title: "First", position: 1 }, { id: 9, course_id: 8, title: "Other", position: 1 }]
          : ref === "lessons"
            ? [{ id: 11, course_id: 1, module_id: 1, title: "Hello", position: 1, preview: true }, { id: 21, course_id: 1, module_id: 2, title: "Again", position: 1, preview: false, opens_at: "2026-10-20T08:00:00Z" }]
            : [],
    })) as PublicClient["list"];
    expect(await publicSource(fakeClient({ list })).outline("1")).toEqual([
      { id: "1", title: "First", lessons: [{ id: "11", title: "Hello", preview: true, opensAt: null }] },
      { id: "2", title: "Second", lessons: [{ id: "21", title: "Again", preview: false, opensAt: "2026-10-20T08:00:00Z" }] },
    ]);
  });
  it("saves on the course's own row: an update when it exists, a create when it doesn't", async () => {
    const calls: string[] = [];
    const port = publicSource(
      fakeClient({
        list: (async () => ({ data: [{ id: 9, course_id: 3, saved: false }] })) as PublicClient["list"],
        update: (async (ref: string, id: string, v: Record<string, unknown>) => (calls.push(`update ${ref} ${id} ${JSON.stringify(v)}`), {})) as PublicClient["update"],
        create: (async (ref: string, v: Record<string, unknown>) => (calls.push(`create ${ref} ${JSON.stringify(v)}`), {})) as PublicClient["create"],
      }),
    );
    await port.setSaved("3", true);
    await port.setSaved("4", true);
    await port.setSaved("5", false);
    expect(calls).toEqual(['update saved_courses 9 {"saved":true}', 'create saved_courses {"course_id":"4","saved":true}']);
  });
});

describe("the public source's enrolments (slice 2)", () => {
  it("joins a plan by its row's key, by the payment service, and goes to its page", async () => {
    const asked: unknown[] = [];
    const memberships = {
      start: async (input: unknown) => (asked.push(input), { id: "9", next: "page", url: "https://pay.example/9" }),
    } as unknown as PublicClient["memberships"];
    const legal = (async () => ({ version: 4, publishedAt: "2026-11-02T10:00:00Z", texts: {}, identity: null })) as unknown as PublicClient["legal"];
    expect(await publicSource(fakeClient({ memberships, legal })).joinPlan("3", "en-US", { terms: true, earlyStart: true })).toBe("https://pay.example/9");
    // The consent goes with the start: the terms' published version, and the start-now answer.
    expect(asked).toEqual([{ plan: "3", way: "provider", locale: "en-US", legal: { version: "4", earlyStart: true } }]);
  });
  it("reads the learner's memberships; the credits left wait on LA1", async () => {
    const memberships = {
      mine: async () => ({ member: true, memberships: [{ id: "1", plan: "3", status: "active", current: true, paidThrough: "2026-10-31", endsAt: null, renewsAt: "2026-11-01", cancelTakesAt: "2026-10-31", nextPlan: null, startedAt: "2026-10-01T08:00:00.000Z", actions: ["cancel", "change", "manage"] }] }),
    } as unknown as PublicClient["memberships"];
    expect(await publicSource(fakeClient({ memberships })).memberships()).toEqual([{ id: "1", planId: "3", current: true, ending: false, over: false, paidThrough: "2026-10-31", endsAt: null, creditsLeft: null, renewsAt: "2026-11-01", cancelTakesAt: "2026-10-31", nextPlanId: null, withdrawUntil: null, renewalOnly: false, can: { cancel: true, undo: false, change: true, manage: true } }]);
  });
  it("a membership is withdrawn from while Adminium offers it: 14 days from joining, or a UK renewal's; a refusal says why", async () => {
    const line = { id: "1", plan: "3", status: "active", current: true, paidThrough: "2026-10-31", endsAt: null, renewsAt: null, cancelTakesAt: null, nextPlan: null, startedAt: "2026-10-01T08:00:00.000Z" };
    const asked: string[] = [];
    const memberships = {
      mine: async () => ({ member: true, memberships: [{ ...line, actions: ["withdraw"] }, { ...line, id: "2", coolingOffUntil: "2026-12-15T08:00:00.000Z", actions: ["withdraw"] }] }),
      withdraw: async (id: string) => {
        if (id === "2") throw new PublicApiError("PUBLIC_MEMBERSHIP_REFUSED", 409, "no", undefined, { reason: "not-now" });
        asked.push(id);
        return { url: null, ...({ "1": { refund: "12.00", pending: false }, "3": { refund: null, pending: false }, "4": { refund: null, pending: true } } as const)[id as "1" | "3" | "4"] };
      },
    } as unknown as PublicClient["memberships"];
    const port = publicSource(fakeClient({ memberships }));
    expect((await port.memberships()).map((m) => [m.withdrawUntil, m.renewalOnly])).toEqual([["2026-10-15T08:00:00.000Z", false], ["2026-12-15T08:00:00.000Z", true]]);
    // What comes back, as Adminium answers it: something, nothing more, or once a payment at the bank has arrived.
    expect([await port.withdrawMembership("1"), await port.withdrawMembership("3"), await port.withdrawMembership("4")]).toEqual(["due", "nothing", "pending"]);
    expect(asked).toEqual(["1", "3", "4"]);
    await expect(port.withdrawMembership("2")).rejects.toMatchObject({ reason: "not-now" });
  });
  it("says whether a course's class is full (LA24); buying makes a purchase and starts its payment; free and credit go through the enrol door (LA36)", async () => {
    const list = (async (ref: string) => ({
      data: ref === "classes" ? [{ id: 4, course_id: 1, places: 2, state: "running" }] : ref === "class_members" ? [{ id: 1, class_id: 4, left_on: null }, { id: 2, class_id: 4, left_on: null }] : [],
    })) as PublicClient["list"];
    const port = publicSource(fakeClient({ list }));
    expect(await port.places("1")).toEqual({ classId: "4", full: true, waiting: 0, mine: false });
    expect(await publicSource(fakeClient()).places("1")).toBeNull();
    const waits = async (req: Parameters<typeof port.enrol>[0]) => port.enrol(req).catch((e: WaitingDoor) => e.waits);
    // The purchase door (S5): a purchase of the offer, the page's start-now box, the texts the install keeps a version
    // for, and its payment started: the payment service's page. Parts with no plan of the course in parts wait; a minor asks.
    const made: unknown[] = [];
    const buying = fakeClient({
      list: (async (ref: string) => ({ data: ref === "offers" ? [{ id: 1, kind: "recorded" }] : [] })) as PublicClient["list"],
      config: (async () => ({ refs: { learning_platform_purchases_verified: { actions: ["read"] }, learning_platform_purchases_verified_2: { actions: ["create"] }, learning_platform_approvals_verified_2: { actions: ["create"] } }, legal: { scope: "i", version: 3, legalVersion: { learning_platform_purchases_verified_2: "legal_version" } } })) as unknown as PublicClient["config"],
      create: (async (ref: string, values: unknown) => (made.push([ref, values]), { id: 41 })) as PublicClient["create"],
      payments: { start: async (ref: string, id: string) => (made.push(["start", ref, id]), { payUrl: "https://pay.example/41" }) } as unknown as PublicClient["payments"],
    });
    const shop = publicSource(buying);
    expect(await shop.enrol({ way: "buy", offerId: "1", parts: false, startNow: true })).toEqual({ kind: "page", url: "https://pay.example/41" });
    expect(made).toEqual([
      ["learning_platform_purchases_verified_2", { offer_id: "1", legal_version: "3", start_now: "digital" }],
      ["start", "learning_platform_purchases_verified", "41"],
    ]);
    expect(await waits({ way: "buy", offerId: "1", parts: true, startNow: false })).toEqual(["parts"]);
    expect(await shop.enrol({ way: "guardian", offerId: "1" })).toEqual({ kind: "asked", guardian: "" });
    expect(made.at(-1)).toEqual(["learning_platform_approvals_verified_2", { offer_id: "1" }]);
    const asked: unknown[] = [];
    const enrol = (async (ref: string, id: string | number, input: unknown) => {
      asked.push([ref, id, input]);
      return { enrolment: {}, way: "free", created: true };
    }) as PublicClient["enrol"];
    const door = publicSource(fakeClient({ enrol }));
    expect(await door.enrol({ way: "free", courseId: "1" })).toEqual({ kind: "opened", courseId: "1" });
    expect(await door.enrol({ way: "credit", courseId: "2", membershipId: "7" })).toEqual({ kind: "opened", courseId: "2" });
    expect(asked).toEqual([["enrolments", "1", { way: "free" }], ["enrolments", "2", { way: "credit", membership: "7" }]]);
  });
  it("joins the waiting list for the class", async () => {
    const made: unknown[] = [];
    const create = (async (ref: string, v: unknown) => (made.push([ref, v]), {})) as PublicClient["create"];
    await publicSource(fakeClient({ create })).joinWaitingList("10", "4");
    expect(made).toEqual([["waiting_list", { course_id: "10", class_id: "4" }]]);
  });
});

describe("somebody too young, signed in", () => {
  const at = (person: Record<string, unknown>, held: Record<string, unknown[]> = {}, forgets: () => Promise<void> = async () => undefined) => {
    const calls: string[] = [];
    const client = fakeClient({
      list: (async (ref: string) => ({ data: ref === "people" ? [{ id: 7, ...person }] : (held[ref] ?? []) })) as PublicClient["list"],
      update: (async (ref: string, id: string, v: Record<string, unknown>) => (calls.push(`update ${ref} ${id} ${JSON.stringify(v)}`), {})) as PublicClient["update"],
      forgetMe: (async () => (calls.push("forget"), forgets())) as unknown as PublicClient["forgetMe"],
      signOut: (async () => void calls.push("out")) as PublicClient["signOut"],
      memberships: { mine: async () => ({ memberships: [] }) } as unknown as PublicClient["memberships"],
    });
    return { port: publicSource(client), calls };
  };
  const told = ['update people 7 {"too_young":true}', "out"];
  it("made the account themselves and holds nothing: it is erased", async () => {
    for (const came_by of ["self", "seat"]) {
      const { port, calls } = at({ came_by });
      expect(await port.tooYoung()).toBe("erased");
      expect(calls).toEqual(["forget", "out"]);
    }
  });
  it("the school made it, or something hangs on it: it stays, and the school is told", async () => {
    for (const [person, held] of [[{ came_by: null }, {}], [{ came_by: "office" }, {}], [{ came_by: "self" }, { enrolments: [{ id: 1 }] }], [{ came_by: "self" }, { purchases: [{ id: 1 }] }], [{ came_by: "self" }, { class_members: [{ id: 1 }] }], [{ came_by: "self" }, { seats: [{ id: 1 }] }]] as const) {
      const { port, calls } = at(person, held as Record<string, unknown[]>);
      expect(await port.tooYoung()).toBe("told");
      expect(calls).toEqual(told);
    }
  });
  it("refused by Adminium, the school is told; with no answer, nothing is claimed", async () => {
    const refused = at({ came_by: "self" }, {}, async () => Promise.reject(new PublicApiError("PUBLIC_MEMBERSHIP_RUNNING", 409, "no")));
    expect(await refused.port.tooYoung()).toBe("told");
    expect(refused.calls).toEqual(["forget", ...told]);
    const silent = at({ came_by: "self" }, {}, async () => Promise.reject(new Error("offline")));
    await expect(silent.port.tooYoung()).rejects.toThrow("offline");
    expect(silent.calls).toEqual(["forget"]);
  });
});

describe("the public source's week (slice 3)", () => {
  it("reads the learner's certificates", async () => {
    const list = (async (ref: string) => ({ data: ref === "certificates" ? [{ id: 1, code: "CRT-0000000001", course_id: 1, title: "Portuguese for Newcomers (A1)", holder_name: "A. D.", issued_on: "2026-09-28", revoked_at: null }] : [] })) as PublicClient["list"];
    expect(await publicSource(fakeClient({ list })).certificates()).toEqual([{ courseId: "1", title: "Portuguese for Newcomers (A1)", holder: "A. D.", issuedOn: "2026-09-28", code: "CRT-0000000001", revoked: false, expiresOn: null, revokedAt: null, revokedReason: null }]);
  });
  it("the week reads the learner's class sessions (LA1); the calendar link and the code need the raw doors (LA7, LA20)", async () => {
    const list = (async (ref: string) => ({
      data: ref === "sessions" ? [{ id: 3, course_id: 7, class_id: 4, n: 5, title: "B1 Evenings", starts_at: "2026-10-13T18:00:00Z", ends_at: "2026-10-13T19:30:00Z", recorded: true, meeting_link: "https://meet.example.com/x", state: "planned" }] : [],
    })) as PublicClient["list"];
    const port = publicSource(fakeClient({ list }));
    expect((await port.agenda("2026-10-12", "2026-10-18")).items).toEqual([{ kind: "session", id: "3", courseId: "7", className: "B1 Evenings", n: 5, startsAt: "2026-10-13T18:00:00Z", endsAt: "2026-10-13T19:30:00Z", recorded: true, online: true, room: null }]);
    const waits = (p: Promise<unknown>) => p.then(() => [], (e: WaitingDoor) => e.waits);
    expect(await waits(port.calendarFeed())).toEqual(["LA7"]);
    expect(await waits(port.resetCalendarFeed())).toEqual(["LA7"]);
    expect(await waits(port.sendSessionCode("9", "7QK4"))).toEqual(["LA20"]);
  });
  it("counts from the real clock", () => {
    const before = Date.now();
    expect(publicSource(fakeClient()).now()).toBeGreaterThanOrEqual(before);
  });
});

describe("the public source's lesson and talk (slice 4)", () => {
  it("a lesson plays its own film, never another lesson's; the player asks for each link itself", async () => {
    const tables: Record<string, Record<string, unknown>[]> = {
      lessons: [{ id: 87, course_id: 7, module_id: 1, title: "Linked", position: 3 }, { id: 88, course_id: 7, module_id: 1, title: "Odd", position: 4 }, { id: 86, course_id: 7, module_id: 1, title: "Requests", position: 2 }, { id: 85, course_id: 7, module_id: 1, title: "Hello", position: 1 }],
      modules: [{ id: 1, course_id: 7, title: "One", position: 1 }],
      courses: [{ id: 7, title: "English" }],
      lesson_media: [
        { id: 1, lesson_id: 85, kind: "video", file: "fil_other", position: 1 },
        { id: 3, lesson_id: 86, kind: "captions", file: "fil_vtt", captions_language: "pt-PT", position: 2 },
        { id: 2, lesson_id: 86, kind: "video", file: "vid_abc", seconds: 62, position: 1 },
        { id: 4, lesson_id: 87, kind: "video", file: null, position: 1 },
        { id: 5, lesson_id: 87, kind: "video_link", link: "https://player.vimeo.com/video/76979871", position: 2 },
        { id: 6, lesson_id: 88, kind: "video_link", link: "https://evil.example/embed/1", position: 1 },
      ],
    };
    const links: string[] = [];
    const list = (async (ref: string) => ({ data: tables[ref.split("#")[0]!] ?? [] })) as PublicClient["list"];
    const get = (async (ref: string, id: string) => tables[ref]!.find((r) => String(r["id"]) === id)) as PublicClient["get"];
    const mediaLink = (async (ref: string, id: string, column: string) => (links.push(`${ref} ${id} ${column}`), { url: `/f/${id}` })) as unknown as PublicClient["mediaLink"];
    const port = publicSource(fakeClient({ list, get, mediaLink }));
    const { video } = await port.lesson("86");
    expect(video).toMatchObject({ seconds: 62, url: null, captions: "pt-PT", film: { id: "2", captions: [{ id: "3", language: "pt-PT" }] } });
    expect(links).toEqual([]);
    await video!.film!.link("2");
    expect(links).toEqual(["lesson_media 2 file"]);
    expect((await port.lesson("85")).video).toMatchObject({ film: { id: "1" }, embed: null });
    // A film on YouTube or Vimeo is its player's own address, beside a new film still on its way; any other address is none.
    expect((await port.lesson("87")).video).toMatchObject({ film: null, url: null, embed: "https://player.vimeo.com/video/76979871" });
    expect((await port.lesson("88")).video).toMatchObject({ film: null, url: null, embed: null });
  });
  it("saves the place in a lesson on the learner's own progress row, and their notes (LA1)", async () => {
    const calls: string[] = [];
    const list = (async (ref: string) => ({ data: ref === "progress" ? [{ id: 5, lesson_id: 86, seconds: 500, position: 300 }] : ref === "notes" ? [{ id: 2, lesson_id: 86, at_second: 30, body: "b" }, { id: 1, lesson_id: 86, at_second: 10, body: "a" }, { id: 3, lesson_id: 86, at_second: 5, body: "gone", removed_at: "x" }] : [] })) as PublicClient["list"];
    const update = (async (ref: string, id: string, v: Record<string, unknown>) => (calls.push(`update ${ref} ${id} ${Object.keys(v).join(",")}`), {})) as PublicClient["update"];
    const create = (async (ref: string, v: Record<string, unknown>) => (calls.push(`create ${ref} ${JSON.stringify(v)}`), {})) as PublicClient["create"];
    const port = publicSource(fakeClient({ list, update, create }));
    await port.savePosition("86", 402);
    await port.savePosition("87", 12);
    expect(calls[0]).toBe("update progress 5 position,seconds,seen_at");
// The row first, then what is on it: a lesson is finished by a change, which Adminium hears.
    expect(calls[1]).toBe('create progress {"lesson_id":"87"}');
    expect(calls[2]).toMatch(/^update progress \S+ position,seconds/);
    calls.splice(2, 1);
    expect((await port.notes("86")).map((n) => n.body)).toEqual(["a", "b"]);
    await port.deleteNote("2");
    expect(calls[2]).toBe("update notes 2 removed_at");
  });
  it("in test mode a guardian's yes is not taken: the purchase it makes would be a real one", async () => {
    const sent: string[] = [];
    const raw = { ref: async (name: string) => name, file: async () => { throw new Error("no file"); }, send: async (method: string, path: string, body?: unknown) => (sent.push(`${method} ${path} ${JSON.stringify(body ?? null)}`), { data: { following: [{ id: "1", state: "active", reaches: true, person: { key: "k", name: "Leo" } }], followedBy: [] } }) } as unknown as RawDoors;
    const at = (test: boolean) => publicSource(fakeClient({ payments: { available: async () => ({ online: true, test }), start: async () => ({ payUrl: "https://school.example/pay/x" }) } as unknown as PublicClient["payments"], list: (async (ref: string) => ({ data: ref === "purchases" ? [{ id: 4, approval_id: 9 }] : [] })) as PublicClient["list"] }), raw);
    await expect(at(true).answerApproval("9", true, "en-US")).rejects.toBeInstanceOf(NotInTestMode);
    expect(sent.filter((s) => s.startsWith("PATCH"))).toEqual([]);
    expect(await at(true).answerApproval("9", false, "en-US")).toBeNull();
    expect(await at(false).answerApproval("9", true, "en-US")).toBe("https://school.example/pay/x");
    expect(sent.filter((s) => s.startsWith("PATCH"))).toHaveLength(2);
  });
  it("asks for a lesson changed since it was begun to be read again, and makes a check's row before the check", async () => {
    const calls: string[] = [];
    const lesson = { id: 86, course_id: 7, module_id: 1, title: "Requests", position: 1, finish: 1, minutes: 14 };
    const held = async (progress: Record<string, unknown>[], of: Record<string, unknown> = {}, locked: Record<string, unknown>[] = []) => {
      calls.length = 0;
      // Without a config both reads have one name: what the learner holds first, the course's outline after it.
      let reads = 0;
      const list = (async (ref: string) => ({ data: ref === "progress" ? progress : ref === "lessons" ? [{ ...lesson, ...of }, ...(reads++ === 0 ? [] : locked)] : [] })) as PublicClient["list"];
      const get = (async () => ({ ...lesson, ...of })) as unknown as PublicClient["get"];
      const update = (async (ref: string, id: string, v: Record<string, unknown>) => (calls.push(`update ${ref} ${id} ${Object.keys(v).join(",")}`), {})) as PublicClient["update"];
      const create = (async (ref: string, v: Record<string, unknown>) => (calls.push(`create ${ref} ${Object.keys(v).join(",")}`), {})) as PublicClient["create"];
      const view = await publicSource(fakeClient({ list, get, update, create })).lesson("86");
      await new Promise((r) => setTimeout(r, 0));
      return { calls: [...calls], view };
    };
    const row = { id: 5, lesson_id: 86, finish: 1, minutes: null, done: 0 };
    // Begun before the school set the film's length: asked for once, and not again when it was read.
    expect((await held([row])).calls).toEqual(["update progress 5 facts_asked_at"]);
    expect((await held([{ ...row, finish_now: 1, minutes_now: 14 }])).calls).toEqual([]);
    expect((await held([{ ...row, minutes: 14 }])).calls).toEqual([]);
    // Finished stays finished: what the lesson became since is not read onto it.
    expect(await held([{ ...row, done: 1 }])).toMatchObject({ calls: [], view: { done: true, finish: "watch", ticked: false } });
    expect(await held([], { finish: 2 })).toMatchObject({ calls: ["create progress lesson_id,seen_at"], view: { done: false, finish: "check" } });
    expect((await held([])).calls).toEqual([]);
    // Ticked before the day was kept, and a lesson waits for it: asked for its day.
    const waits = { ...row, course_id: 7, finish: 0, minutes: 14, done: 1, marked_done_at: "2026-10-12T10:00:00Z" };
    expect((await held([waits], { finish: 0 }, [{ ...lesson, id: 87, position: 2 }])).calls).toEqual(["update progress 5 facts_asked_at"]);
    expect((await held([{ ...waits, completed_at: "2026-10-12T10:00:01Z" }], { finish: 0 }, [{ ...lesson, id: 87, position: 2 }])).calls).toEqual([]);
    expect((await held([{ ...row, finish: 0, minutes: 14, done: 1, marked_done_at: "2026-10-12T10:00:00Z" }], { finish: 0 })).view).toMatchObject({ done: true, ticked: true });
  });
  it("reads a held course's talk by short name and writes the learner's own question, reply and report (LA35, LA39)", async () => {
    const made: [string, unknown][] = [];
    const lists: Record<string, Record<string, unknown>[]> = {
      people: [{ id: 7, name: "Aylin Demir" }],
      posts: [
        { id: 1, course_id: 3, lesson_id: null, room_id: null, parent_id: null, person_id: 9, author_name: "Hugo M.", body: "When is the test?", created_at: "2026-10-12T10:00:00Z" },
        { id: 2, course_id: 3, lesson_id: null, room_id: null, parent_id: 1, person_id: null, staff_author: "u1", body: "Friday.", created_at: "2026-10-12T11:00:00Z" },
        { id: 3, course_id: 3, lesson_id: null, room_id: 5, parent_id: null, person_id: 7, author_name: "Aylin D.", body: "Hi room", created_at: "2026-10-12T12:00:00Z" },
        // Her own, hidden: a fake client has no config, so `posts#mine` reads this same list.
        { id: 4, course_id: 3, lesson_id: null, room_id: null, parent_id: null, author_name: "Aylin D.", body: "Off topic", hidden: true, created_at: "2026-10-12T13:00:00Z" },
      ],
      report_decisions: [{ id: 1, post_id: 4, decision: "hidden", reason: "Off-topic" }],
      rooms: [{ id: 5, course_id: 3, name: "Room A", open: true, meeting_link: null, members: 4 }],
      room_members: [{ id: 1, room_id: 5, person_id: 7 }],
    };
    const list = (async (ref: string) => ({ data: lists[ref] ?? [] })) as PublicClient["list"];
    const create = (async (ref: string, values: unknown) => (made.push([ref, values]), {})) as PublicClient["create"];
    const port = publicSource(fakeClient({ list, create }));
    const [q] = await port.posts("3", "class");
    expect(q).toMatchObject({ id: "1", by: "Hugo M.", mine: false, body: "When is the test?", answer: { by: "", role: "teacher", body: "Friday." } });
    expect((await port.posts("3", "class")).find((p) => p.id === "4")).toMatchObject({ mine: true, hidden: { reason: "Off-topic" } });
    expect(await port.rooms()).toMatchObject([{ id: "5", name: "Room A", members: 4, posts: [{ id: "3", by: "Aylin D.", mine: true }] }]);
    await port.ask("3", null, "?");
    await port.reply("1", "Thanks");
    await port.report("1", "rude", "");
    await port.postToRoom("5", "Hello");
    expect(made).toEqual([
      ["posts", { course_id: "3", body: "?" }],
      ["posts", { course_id: 3, parent_id: "1", body: "Thanks" }],
      ["reports", { post_id: "1", reason: "rude" }],
      ["posts", { course_id: 3, room_id: "5", body: "Hello" }],
    ]);
  });
  it("reads the learner's conversations with their messages, the school speaking as one", async () => {
    const list = (async (ref: string) => ({
      data:
        ref === "conversations"
          ? [{ id: 1, subject: "Room 4 on Wednesday", state: "open", copies_guardian: true, created_at: "2026-10-12T16:50:00Z" }]
          : ref === "conversation_messages"
            ? [
                { id: 2, conversation_id: 1, from: "person", body: "OK, thank you!", read_at: null, created_at: "2026-10-12T17:20:00Z" },
                { id: 1, conversation_id: 1, from: "staff", staff_author: "marta", body: "Wednesday we meet in Room 4.", read_at: "2026-10-12T17:15:00Z", created_at: "2026-10-12T16:50:00Z" },
              ]
            : [],
    })) as PublicClient["list"];
    const [c] = await publicSource(fakeClient({ list })).conversations();
    expect(c).toMatchObject({ id: "1", subject: "Room 4 on Wednesday", with: null, open: true, copiesGuardian: true });
    expect(c!.messages.map((m) => [m.mine, m.body])).toEqual([
      [false, "Wednesday we meet in Room 4."],
      [true, "OK, thank you!"],
    ]);
  });
  it("writes a reply, and a new conversation with its first message", async () => {
    const made: [string, unknown][] = [];
    const create = (async (ref: string, values: unknown) => {
      made.push([ref, values]);
      return { id: ref === "conversations" ? 5 : 9 };
    }) as PublicClient["create"];
    const port = publicSource(fakeClient({ create }));
    await port.sendMessage("1", "Thanks");
    expect(await port.startConversation("My invoice", null, "Is it paid?")).toBe("5");
    expect(made).toEqual([
      ["conversation_messages", { conversation_id: "1", body: "Thanks" }],
      ["conversations", { subject: "My invoice" }],
      ["conversation_messages", { conversation_id: "5", body: "Is it paid?" }],
    ]);
  });
});

describe("the public source's results (slice 6)", () => {
  const lists: Record<string, Record<string, unknown>[]> = {
    grades: [{ id: 1, grade_item_id: 11, mark: "78.00", comment: null }],
    grade_items: [{ id: 11, course_id: 7, category_id: 21, title: "Homework 1", out_of: "100", position: 1 }],
    grade_categories: [{ id: 21, course_id: 7, name: "Homework", weight: "30.00", position: 1 }],
    courses: [{ id: 7, title: "B1 Evenings — Term 1", grade_scale: "percent", pass_mark: "60.00" }],
    certificates: [{ code: "CRT-1", title: "B1", course_id: 7, issued_on: "2026-09-28", revoked_at: null }],
  };
  const asked: [string, unknown][] = [];
  const list = (async (ref: string, q: unknown) => {
    asked.push([ref, q]);
    return { data: lists[ref] ?? [] };
  }) as PublicClient["list"];
  it("reads the released marks with their items and categories, decimals as numbers", async () => {
    const [b1] = await publicSource(fakeClient({ list })).grades();
    expect(b1).toEqual({ courseId: "7", title: "B1 Evenings — Term 1", scale: "percent", passMark: 60, categories: [{ name: "Homework", weight: 30 }], items: [{ id: "11", title: "Homework 1", category: "Homework", mark: 78, outOf: 100, comment: null }], waiting: [] });
  });
  it("checks a certificate by its code, with the name its holder chose to show (D53, LA52)", async () => {
    const named = (async () => ({ data: [{ code: "CRT-2", title: "B1", course_id: 7, holder_name: "L. S.", issued_on: "2026-09-28", revoked_at: null }] })) as unknown as PublicClient["list"];
    expect(await publicSource(fakeClient({ list: named })).checkCertificate("CRT-2")).toMatchObject({ name: "L. S.", initials: true });
    const full = (async () => ({ data: [{ code: "CRT-3", title: "B1", course_id: 7, holder_name: "Aylin Demir", issued_on: "2026-09-28", revoked_at: null }] })) as unknown as PublicClient["list"];
    expect(await publicSource(fakeClient({ list: full })).checkCertificate("CRT-3")).toMatchObject({ name: "Aylin Demir", initials: false });
  });
  it("checks a certificate by its code, with no name where the certificate holds none", async () => {
    const check = await publicSource(fakeClient({ list })).checkCertificate(" crt-1 ");
    expect(asked).toContainEqual(["certificates", { code: "CRT-1", limit: 1 }]);
    expect(check).toEqual({ title: "B1", courseTitle: "B1 Evenings — Term 1", issuedOn: "2026-09-28", expiresOn: null, revokedAt: null, name: null, initials: false });
  });
});

describe("the public source's work (slice 5)", () => {
  it("reads a held course's work and writes the learner's draft and hand-in, and peer feedback (LA35)", async () => {
    const made: string[] = [];
    const lists: Record<string, Record<string, unknown>[]> = {
      people: [{ id: 7 }],
      assignments: [
        { id: 3, course_id: 2, kind: "work", title: "Email to a client", due_at: "2099-10-20T22:00:00Z", late_allowed: false, rubric_id: 8 },
        { id: 4, course_id: 2, kind: "peer", title: "Read a classmate", peer_ends_at: "2099-10-22T22:00:00Z", rubric_id: 8 },
      ],
      rubrics: [{ id: 8, criteria: JSON.stringify([{ name: "Clear?", levels: [{ label: "Yes" }, { label: "No" }] }]) }],
      // A fake client has no config: a variant's name reaches the table's one list (`named`).
      submissions: [{ id: 11, assignment_id: 3, state: "draft", body: "Dear", saved_at: "2026-10-12T10:00:00Z" }, { id: 31, body: "A paragraph" }],
      peer_assignments: [{ id: 21, assignment_id: 4, submission_id: 31 }],
      courses: [{ id: 2, title: "Business English Emails", grade_scale: "percent", pass_mark: "60" }],
    };
    const list = (async (ref: string) => ({ data: lists[ref] ?? [] })) as PublicClient["list"];
    const create = (async (ref: string, v: Record<string, unknown>) => (made.push(`create ${ref} ${Object.keys(v).join(",")}`), {})) as PublicClient["create"];
    const update = (async (ref: string, id: string, v: Record<string, unknown>) => (made.push(`update ${ref} ${id} ${Object.keys(v).join(",")}`), {})) as PublicClient["update"];
    const port = publicSource(fakeClient({ list, create, update }));
    expect((await port.workList()).map((w) => [w.kind, w.id])).toEqual([["work", "3"], ["peer", "4"]]);
    expect(await port.work("3")).toMatchObject({ title: "Email to a client", courseTitle: "Business English Emails", passMark: 60, submission: { state: "draft", body: "Dear" } });
    await port.saveDraft("3", "Dear client");
    expect(await port.handIn("3", "Dear client,", [])).toEqual({ late: false });
    expect(await port.peerReview("4")).toMatchObject({ items: [{ id: "21", body: "A paragraph", sent: false }], questions: [{ text: "Clear?", levels: ["Yes", "No"] }] });
    await port.sendFeedback("21", ["Yes"], "More examples.");
    expect(made).toEqual(["update submissions 11 body,saved_at", "update submissions 11 body,state", "create peer_reviews peer_assignment_id,feedback"]);
  });
  it("asks for more time through the served extensions entry", async () => {
    const made: [string, unknown][] = [];
    const create = (async (ref: string, values: unknown) => {
      made.push([ref, values]);
      return { id: 3 };
    }) as PublicClient["create"];
    await publicSource(fakeClient({ create })).askExtension("3", "2026-10-17T22:59:00.000Z");
    expect(made).toEqual([["extensions", { assignment_id: "3", until: "2026-10-17T22:59:00.000Z" }]]);
  });
});

describe("leaving with no sign-in", () => {
  const form = { name: "Nora Kay", contract: "Teen B1", email: "nora@example.com" };
  it("a withdrawal is one row, as typed, with the key of its press; Adminium numbers and stamps it", async () => {
    const sent: unknown[] = [];
    const create = (async (...args: unknown[]) => (sent.push(args), { number: "WD-1001", received_at: "2026-12-24T10:00:00.000Z" })) as unknown as PublicClient["create"];
    const port = publicSource(fakeClient({ create, signedInAs: async () => null }));
    expect(await port.withdrawNotice(form, "de-DE", "k")).toEqual({ ...form, number: "WD-1001", receivedAt: "2026-12-24T10:00:00.000Z" });
    expect(sent).toEqual([["withdrawal_notices", { name: "Nora Kay", order_ref: "Teen B1", scope: "all", email: "nora@example.com", language: "de-DE", client_key: "k" }]]);
  });
  it("too many is said as that; anything else stays what it was", async () => {
    const failing = (e: unknown) => publicSource(fakeClient({ create: (async () => Promise.reject(e)) as unknown as PublicClient["create"] })).withdrawNotice(form, "en-US", "k");
    await expect(failing(new PublicApiError("PUBLIC_LIMIT_REACHED", 409, "x"))).rejects.toBeInstanceOf(TooMany);
    await expect(failing(new PublicApiError("PUBLIC_RATE_LIMITED", 429, "x"))).rejects.toBeInstanceOf(TooMany);
    await expect(failing(new PublicApiError("PUBLIC_NETWORK_UNAVAILABLE", 0, "x"))).rejects.toBeInstanceOf(PublicApiError);
  });
  it("a cancellation names the plan by its key when the words are its name, and as typed when they are not", async () => {
    const sent: Record<string, unknown>[] = [];
    const memberships = { cancelForm: async (v: Record<string, unknown>) => (sent.push(v), { sentTo: "n…@example.com", receivedAt: "2026-12-24T10:00:00.000Z", kind: "ordinary", endsOn: null, plan: null }) } as unknown as PublicClient["memberships"];
    const list = (async () => ({ data: [{ id: 3, name: "Library" }, { id: 4, name: "Pick 3" }] })) as unknown as PublicClient["list"];
    const port = publicSource(fakeClient({ memberships, list }));
    const ask = { kind: "ordinary" as const, reason: null, name: "Nora Kay", email: "nora@example.com", contract: " library ", endsOn: null };
    expect(await port.cancelByForm(ask, "fr-FR")).toEqual({ ...ask, sentTo: "n…@example.com", receivedAt: "2026-12-24T10:00:00.000Z" });
    await port.cancelByForm({ ...ask, contract: "the monthly one", endsOn: "2027-01-31" }, "fr-FR");
    await port.cancelByForm({ ...ask, contract: "" }, "fr-FR");
    const base = { kind: "ordinary", name: "Nora Kay", email: "nora@example.com", locale: "fr-FR" };
    expect(sent).toEqual([{ ...base, plan: "3" }, { ...base, plan: "the monthly one", endsOn: "2027-01-31" }, base]);
    expect(planNamed("Library", [{ id: 1, name: "Library" }, { id: 2, name: "library" }])).toBeNull();
  });
});
