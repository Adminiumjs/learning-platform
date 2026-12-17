import { describe, expect, it } from "vitest";

import { SignInError, shapeFor, type Me } from "../../data/port.ts";
import { SAMPLE_CODE, SAMPLE_LINK, sampleSource } from "../../data/sampleSource.ts";
import { afterSignIn, looksLikeCode, looksLikeEmail, maskEmail } from "./signInFlow.ts";

const me = (over: Partial<Me> = {}): Me => ({ id: "1", name: "A", email: "a@example.com", language: "en", ageConfirmed: true, minor: false, certificateName: "initials", inSchool: false, guards: false, ...over });

describe("S6's checks", () => {
  it("reads an address and a six-digit code (spaces allowed, as the board shows 482 917)", () => {
    expect(looksLikeEmail("aylin.demir@example.com")).toBe(true);
    expect(looksLikeEmail("aylin")).toBe(false);
    expect(looksLikeCode("482 917")).toBe(true);
    expect(looksLikeCode("48291")).toBe(false);
  });
  it("shows the address with its local part cut, as the board does", () => {
    expect(maskEmail("aylin.demir@example.com")).toBe("a…@example.com");
  });
  it("asks the age question only of an adult who never answered it (D15); a minor's age is the office's", () => {
    expect(afterSignIn(me())).toBe("done");
    expect(afterSignIn(me({ ageConfirmed: false }))).toBe("age");
    expect(afterSignIn(me({ ageConfirmed: false, minor: true }))).toBe("done");
    expect(afterSignIn(null)).toBe("done");
  });
});

describe("signing in on the sample", () => {
  it("a wrong code counts down; the right one signs in", async () => {
    const port = sampleSource();
    await port.requestLink("aylin.demir@example.com", "en-US");
    expect(await port.verifyCode("aylin.demir@example.com", "111111")).toEqual({ ok: false, triesLeft: 4 });
    expect(await port.verifyCode("aylin.demir@example.com", SAMPLE_CODE)).toEqual({ ok: true });
    expect((await port.me())?.name).toBe("Aylin Demir");
  });
  it("a code for an address never sent one is refused as run out", async () => {
    const port = sampleSource();
    await expect(port.verifyCode("aylin.demir@example.com", SAMPLE_CODE)).rejects.toBeInstanceOf(SignInError);
  });
  it("the link opens once", async () => {
    const port = sampleSource();
    await port.requestLink("leo.santos@example.com", "en-US");
    expect(await port.openLink(SAMPLE_LINK)).toBe(true);
    expect(await port.openLink(SAMPLE_LINK)).toBe(false);
    const leo = await port.me();
    expect(leo?.minor).toBe(true);
    expect(leo?.inSchool).toBe(true);
  });
  it("signing out everywhere ends the session", async () => {
    const port = sampleSource({ as: "aylin.demir@example.com" });
    await port.signOutEverywhere();
    expect(await port.me()).toBeNull();
  });
});

describe("the menus a learner gets (plan §9.3, A-shell)", () => {
  const all = new Set(["creator", "academy", "school"] as const);
  it("a school's student the school's, an academy's the academy's, a creator's the creator's", () => {
    expect(shapeFor(all, me({ inSchool: true }))).toBe("school");
    expect(shapeFor(all, me())).toBe("academy");
    expect(shapeFor(new Set(["creator"] as const), me())).toBe("creator");
  });
  it("without LA29 (modules unknown) the creator's", () => {
    expect(shapeFor(null, me({ inSchool: true }))).toBe("creator");
  });
  it("on the sample, Aylin gets the academy's and Leo the school's, as the boards draw them", async () => {
    const aylin = await sampleSource({ as: "aylin.demir@example.com" }).me();
    const leo = await sampleSource({ as: "leo.santos@example.com" }).me();
    const modules = await sampleSource().modules();
    expect(shapeFor(modules, aylin)).toBe("academy");
    expect(shapeFor(modules, leo)).toBe("school");
  });
});
