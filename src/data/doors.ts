/**
 * How the public source reaches the school's doors on a live install.
 *
 * REFS. Adminium names each `publicAccess` entry after its real table and its kind (`learning_platform_lessons`,
 * `…_verified`, `…_claimed`, `…_unlocked`, `_2` for a second of the same), and lists them in `/public/config`. The
 * port speaks the app's own table names (`lessons`); `named()` maps each call to the key's ref for that table and that
 * action, and a `table#variant` name picks one of several entries on a table by the columns it shows (`VARIANTS`).
 * Without a config (a test's fake client) every name is passed on as it is.
 *
 * RAW DOORS. A few doors the client has no method for (a guardian's links, a seat taken, the calendar feed, a read
 * for a ward, a create with a session code): `rawDoors()` sends them as the client would, with the page's key and the
 * session the client holds.
 */
import type { PublicAction, PublicClient, PublicRefConfig } from "@adminiumjs/public-client";

/** One of several entries on a table, told apart by the columns it shows. */
interface Variant {
  has?: readonly string[];
  lacks?: readonly string[];
}

/** The entries a table has more than one of (`src/manifest/public.ts`, `gates.ts`), each by what only it shows. */
export const VARIANTS: Record<string, Variant> = {
  // A held course's lessons (`gates.ts`), a published course's outline, and its preview bodies (LA24).
  lessons: { has: ["needs_check"] },
  "lessons#outline": { has: ["module_id", "preview"], lacks: ["body"] },
  "lessons#preview": { has: ["body"], lacks: ["needs_check", "course_open"] },
  // An open course's lessons and media, read with no sign-in (S2c).
  "lessons#open": { has: ["body", "course_open"] },
  lesson_media: { lacks: ["course_open"] },
  "lesson_media#open": { has: ["course_open"] },
  // The learner's own class places, and a course's classes' places taken (LA24).
  class_members: { has: ["extra_time"] },
  "class_members#places": { lacks: ["extra_time", "joined_on"] },
  // The affiliate's own row (S23), and a referral link's name read by its code (D49).
  affiliates: { has: ["code"] },
  "affiliates#link": { has: ["link_name"] },
  // The affiliate's referrals (S23), and the person's own clicks (D49).
  referrals: { has: ["refused_why"] },
  "referrals#mine": { has: ["own"] },
  "referrals#click": { lacks: ["refused_why", "own"] },
  // The learner's own attendance, and the code door (LA20).
  attendance: { has: ["class_id"] },
  "attendance#code": { has: ["recorded_notice_at"] },
  // The learner's own work, and the work they were given to review (D7).
  submissions: { has: ["state"] },
  "submissions#peer": { lacks: ["state"] },
  // The identity entry signs in; the others are the person's own to write: the age answer and their billing, and their name.
  people: { has: ["minor"] },
  "people#details": { has: ["age_confirmed"], lacks: ["minor"] },
  "people#name": { has: ["name"], lacks: ["minor"] },
  // The school's own door, and the one an invitation to a seat opens.
  sign_ups: { lacks: ["seat_holder_id"] },
  "sign_ups#seat": { has: ["seat_holder_id"] },
  // A held course's talk, and the learner's own posts with the hidden ones (LA35).
  posts: { lacks: ["hidden"] },
  "posts#mine": { has: ["hidden"] },
  // The learner's own certificates, and the one anybody checks by its code (S22).
  certificates: { has: ["code"] },
  "certificates#check": { has: ["holder_name"], lacks: ["code"] },
  // The catalogue anyone reads, and the courses the learner holds (LA35).
  courses: { has: ["description"] },
  "courses#held": { lacks: ["description"] },
};

const PREFIX = "learning_platform_";
const refPattern = (table: string) => new RegExp(`(?:^|_)${PREFIX}${table}(?:_(?:claimed|verified|unlocked))?(?:_\\d+)?$`);

/**
 * The entries a key never advertises (`publicConfigOf`: an entry read only by a session that holds, with no claim of
 * its own): the gated reads of `gates.ts`. Adminium names each `<table>_verified`.
 */
export const SESSION_ONLY = new Set(["lessons", "lesson_media", "sessions", "recordings", "courses#held", "posts", "rooms", "assignments", "rubrics", "announcements"]);

/** The key's ref for a table's entry that allows `action`, told apart by its variant; null when the key has none. */
export function refFor(refs: Readonly<Record<string, PublicRefConfig>>, name: string, action: PublicAction): string | null {
  const [table] = name.split("#") as [string];
  const variant = VARIANTS[name] ?? {};
  const pattern = refPattern(table);
  const fits = Object.entries(refs).filter(([ref, r]) => pattern.test(ref) && r.actions.includes(action));
  const chosen = fits.filter(([, r]) => (variant.has ?? []).every((c) => r.expose.includes(c)) && !(variant.lacks ?? []).some((c) => r.expose.includes(c)));
  const found = (chosen[0] ?? (VARIANTS[name] === undefined ? fits[0] : undefined))?.[0];
  if (found !== undefined) return found;
  if (SESSION_ONLY.has(name) && action === "read") {
    // Named as its neighbours are: the same start before the app's prefix (a schema's, on some engines).
    const start = Object.keys(refs).map((ref) => new RegExp(`^(.*?)${PREFIX}`).exec(ref)?.[1]).find((x) => x !== undefined) ?? "";
    return `${start}${PREFIX}${table}_verified`;
  }
  return null;
}

type Named = Pick<PublicClient, "list" | "get" | "create" | "update" | "remove" | "mediaLink" | "file">;

/** The client, speaking the app's table names: each call goes to the key's ref for its table and action. */
export function named(client: PublicClient): PublicClient {
  let refs: Promise<Readonly<Record<string, PublicRefConfig>> | null> | null = null;
  const load = () =>
    (refs ??= (async () => {
      if (typeof client.config !== "function") return null;
      try {
        return (await client.config()).refs;
      } catch {
        refs = null;
        return null;
      }
    })());
  const to = async (name: string, action: PublicAction): Promise<string> => {
    const known = await load();
    if (known === null) return name.split("#")[0]!;
    if (known[name] !== undefined) return name;
    return refFor(known, name, action) ?? name.split("#")[0]!;
  };
  // Each call goes on with the arguments it was given, only its first (the table's name) made the key's ref.
  const via = <K extends keyof Named>(method: K, action: PublicAction): Named[K] =>
    (async (ref: string, ...rest: unknown[]) => (client[method] as (...args: unknown[]) => Promise<unknown>)(await to(ref, action), ...rest)) as unknown as Named[K];
  const over: Named = {
    list: via("list", "read"),
    get: via("get", "read"),
    create: via("create", "create"),
    update: via("update", "update"),
    remove: via("remove", "delete"),
    mediaLink: via("mediaLink", "read"),
    file: via("file", "read"),
  };
  return new Proxy(client, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && prop in over) return over[prop as keyof Named];
      return Reflect.get(target, prop, receiver) as unknown;
    },
  });
}

/** A door the client has no method for, sent as the client sends its own. */
export interface RawDoors {
  send<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, headers?: Record<string, string>): Promise<T>;
  /** A file's bytes from an address the client gave, with the key and the session; the name the server gave it. */
  file(url: string): Promise<{ blob: Blob; disposition: string | null }>;
  /** The key's ref for a table's entry (`refFor`), for a door that names one in its path. */
  ref(name: string, action: PublicAction): Promise<string>;
}

/** An error a raw door answered with, in the client's shape (`code`, `status`). */
export class DoorError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function rawDoors(options: { baseUrl: string; publishableKey: string; client: PublicClient; fetch?: typeof fetch; /** Somebody of the school trying the checkout in test mode: their writes say so, as the client's do. */ csrfToken?: string }): RawDoors {
  const go = options.fetch ?? globalThis.fetch.bind(globalThis);
  const base = options.baseUrl.replace(/\/+$/, "");
  const bearer = (): Record<string, string> => {
    const session = options.client.session();
    return { authorization: `Bearer ${options.publishableKey}`, ...(session === null ? {} : { "x-adminium-public-session": session.token }) };
  };
  const refusal = (res: Response, parsed: unknown) => {
    const error = (parsed as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)?.error;
    return new DoorError(res.status, error?.code ?? "PUBLIC_ERROR", error?.message ?? res.statusText, error?.details ?? {});
  };
  return {
    async send<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
      const res = await go(`${base}/api/v1${path}`, {
        method,
        headers: {
          ...bearer(),
          ...(options.csrfToken === undefined || method === "GET" ? {} : { "x-adminium-csrf": options.csrfToken }),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await res.text();
      const parsed = text === "" ? null : (JSON.parse(text) as unknown);
      if (!res.ok) throw refusal(res, parsed);
      return parsed as T;
    },
    async file(url) {
      const res = await go(url, { headers: bearer() });
      if (!res.ok) throw refusal(res, await res.json().catch(() => null));
      return { blob: await res.blob(), disposition: res.headers.get("content-disposition") };
    },
    async ref(name, action) {
      return refFor((await options.client.config()).refs, name, action) ?? name;
    },
  };
}
