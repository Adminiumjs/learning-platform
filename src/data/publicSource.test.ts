import { PublicApiError, type PublicClient } from "@adminiumjs/public-client";
import { describe, expect, it } from "vitest";

import { SignInError, WaitingDoor } from "./port.ts";
import { problemOf, publicSource } from "./publicSource.ts";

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
  it("passes a code without its spaces, and a wrong one's tries", async () => {
    const port = publicSource(fakeClient());
    expect(await port.verifyCode("a@example.com", "482 917")).toEqual({ ok: true });
    expect(await port.verifyCode("a@example.com", "111111")).toEqual({ ok: false, triesLeft: 3 });
  });
  it("writes only age_confirmed: true for the age question", async () => {
    const calls: unknown[] = [];
    const port = publicSource(fakeClient({ update: (async (...args: unknown[]) => calls.push(args)) as unknown as PublicClient["update"] }));
    await port.confirmAge();
    expect(calls).toEqual([["people", "7", { age_confirmed: true }]]);
  });
  it("keep me signed in waits on LA13", async () => {
    await expect(publicSource(fakeClient()).keepSignedIn(true)).rejects.toEqual(new WaitingDoor(["LA13"]));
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
