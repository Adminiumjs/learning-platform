/**
 * A lesson's film on the school's video service, through the staff port: the upload asked of Adminium for one row, the
 * film sent straight to the service with no session, and each refusal as the screen says it.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { describe, expect, it } from "vitest";

import { liveStaff } from "./liveStaff.ts";
import { FilmRefused } from "./port.ts";

const SERVICE = "https://upload.video.example/u/secret";
interface Call {
  path: string;
  init: RequestInit;
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** The port over a server that answers the schema, and the video routes as `answer` says. */
function staffPort(answer: (path: string) => Response) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: string, init: RequestInit = {}) => {
    const path = String(input);
    if (path.endsWith("/schema")) return json(200, { model: { tables: [{ id: "tbl_9", name: "learning_platform_lesson_media", columns: [] }] } });
    calls.push({ path, init });
    return answer(path);
  }) as unknown as typeof fetch;
  const config = parseStaffConfig({ connectionId: "conn_1", csrfToken: "csrf", timezone: "Europe/Lisbon", tables: { lesson_media: "learning_platform_lesson_media" }, user: { id: "u1", name: "Daniel", email: "d@example.com" } })!;
  return { calls, port: liveStaff(config, async () => null, fetchImpl) };
}
const target = { table: "lesson_media", column: "file", recordId: 7, title: "Making polite requests" };
const film = new Blob(["film"], { type: "video/mp4" });

describe("a film sent to the video service", () => {
  it("is asked for its row, then sent straight to the service without the session", async () => {
    const { port, calls } = staffPort((path) => (path === SERVICE ? new Response(null, { status: 200 }) : json(201, { data: { id: "vid_abc", uploadUrl: SERVICE } })));
    expect(await port.film(film, target)).toBe("vid_abc");
    expect(calls.map((c) => [c.init.method, c.path])).toEqual([["POST", "/api/v1/video/uploads"], ["PUT", SERVICE]]);
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ connectionId: "conn_1", table: "tbl_9", column: "file", recordId: "7", title: "Making polite requests" });
    expect(calls[1]!.init.credentials).toBe("omit");
    expect(calls[1]!.init.headers).toEqual({ "content-type": "video/mp4" });
  });
  it("is null where the install has no video service, so it is kept as a file", async () => {
    const { port, calls } = staffPort(() => json(404, { error: { code: "NOT_FOUND", message: "no" } }));
    expect(await port.film(film, target)).toBeNull();
    expect(calls).toHaveLength(1);
  });
  it("says when the school's hours are used up, by Adminium or by the service, and when it was not sent", async () => {
    const why = async (answer: (path: string) => Response) => staffPort(answer).port.film(film, target).then(() => "sent", (e: unknown) => (e instanceof FilmRefused ? e.why : "other"));
    const made = json.bind(null, 201, { data: { id: "vid_abc", uploadUrl: SERVICE } });
    expect(await why(() => json(409, { error: { code: "VIDEO_HOURS_USED_UP", message: "no" } }))).toBe("hours");
    expect(await why((p) => (p === SERVICE ? new Response(null, { status: 402 }) : made()))).toBe("hours");
    expect(await why((p) => (p === SERVICE ? new Response(null, { status: 500 }) : made()))).toBe("failed");
    expect(await why((p) => { if (p === SERVICE) throw new TypeError("offline"); return made(); })).toBe("failed");
    expect(await why(() => json(403, { error: { code: "FORBIDDEN", message: "no" } }))).toBe("other");
  });
});

describe("where a film stands", () => {
  it("its state and its length in seconds; null for one Adminium no longer knows", async () => {
    const at = (status: number, body: unknown) => staffPort(() => json(status, body)).port.filmState("vid_abc");
    expect(await at(200, { data: { state: "processing", durationMs: null } })).toEqual({ state: "processing", seconds: null });
    expect(await at(200, { data: { state: "ready", durationMs: 61_600 } })).toEqual({ state: "ready", seconds: 62 });
    expect(await at(404, { error: { code: "NOT_FOUND", message: "no" } })).toBeNull();
    await expect(at(500, { error: { code: "INTERNAL", message: "no" } })).rejects.toThrow("no");
  });
});

describe("the school's currency", () => {
  const port = (currency: string | undefined, settings: Record<string, unknown>[]) => {
    const fetchImpl = (async (input: string, init: RequestInit = {}) => {
      if (init.method === "PATCH") return json(200, { data: { id: 1, currency: "CHF" } });
      return json(200, String(input).endsWith("/schema") ? { model: { tables: [] } } : { data: settings, page: { total: settings.length } });
    }) as unknown as typeof fetch;
    const config = parseStaffConfig({ connectionId: "conn_1", csrfToken: "csrf", timezone: "Europe/London", tables: { settings: "learning_platform_settings" }, user: { id: "u1", name: "Olga", email: "o@example.com" }, ...(currency === undefined ? {} : { currency }) })!;
    return liveStaff(config, async () => null, fetchImpl);
  };
  it("is what its settings say, before what the connection says, and at once after a change", async () => {
    for (const connection of [undefined, "USD"]) {
      const school = port(connection, [{ id: 1, currency: "GBP" }]);
      expect(school.currency()).toBe(connection ?? "EUR");
      await school.rows("settings");
      expect(school.currency()).toBe("GBP");
      await school.update("settings", 1, { currency: "CHF" });
      expect(school.currency()).toBe("CHF");
    }
  });
  it("is the connection's where the school has none", async () => {
    const school = port("USD", [{ id: 1, currency: null }]);
    await school.rows("settings");
    expect(school.currency()).toBe("USD");
  });
});
