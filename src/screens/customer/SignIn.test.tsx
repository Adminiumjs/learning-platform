/** Making an account: what the form asks, what it sends, and that somebody too young sends nothing. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { schoolOf } from "../../data/schoolRow.ts";
import { sampleRows, sampleSource } from "../../data/sampleSource.ts";
import { I18nProvider, translator } from "../../i18n/index.tsx";
import SignIn from "./SignIn.tsx";
import { ageChoices, lacksForAccount, type Step } from "./signInFlow.ts";
import TakeSeat, { parseSeat } from "./account/TakeSeat.tsx";

const t = translator("en-US");
const row = sampleRows()["settings"]?.[0] ?? {};
const open = schoolOf({ ...row, sign_up: "anybody" });
const shut = schoolOf({ ...row, sign_up: "school" });
const nop = () => undefined;
const draw = (step: Step, school = open, seat?: string) =>
  renderToStaticMarkup(
    <I18nProvider dir="ltr">
      <SignIn port={sampleSource()} school={school} link={null} onLinkTaken={nop} onSignedIn={nop} onBack={nop} start={{ step }} {...(seat === undefined ? {} : { seat })} />
    </I18nProvider>,
  );

describe("the sign-in page", () => {
  it("offers an account where the school lets anybody make one, and sends the others to the school", () => {
    expect(draw("email")).toContain(t("signin.makeTitle"));
    expect(draw("email", shut)).not.toContain(t("signin.makeTitle"));
    expect(draw("email", shut)).toContain(t("signin.newHere"));
    // A school whose setting was never read is shut.
    expect(schoolOf({}).signUp).toBe(false);
  });
  it("asks for a name, an address, a language and an age, and says what happens to them", () => {
    const out = draw("make");
    for (const words of [t("signin.name"), t("signin.email"), t("signin.language"), t("signin.ageQuestion"), t("signin.ageUnder", { age: 16 }), t("signin.ageMinor", { age: 16, last: 17 }), t("signin.ageAdult", { age: 18 })]) expect(out).toContain(words);
    expect(out).not.toMatch(/type="radio"[^>]*checked/);
    expect(out).toContain("removed after 7 days");
  });
});

describe("the age answers", () => {
  it("are three, and two where a student of the minimum age is of age", () => {
    expect(ageChoices({ minimumAge: 16, ageOfMajority: 18 })).toEqual(["adult", "minor", "no"]);
    expect(ageChoices({ minimumAge: 18, ageOfMajority: 18 })).toEqual(["adult", "no"]);
  });
  it("one is needed, with a name and an address", () => {
    const typed = { name: "Nora", email: "nora@example.com", age: "adult" } as const;
    expect(lacksForAccount(typed)).toBeNull();
    expect(lacksForAccount({ ...typed, name: " " })).toBe("signin.errName");
    expect(lacksForAccount({ ...typed, email: "nora" })).toBe("signin.errEmail");
    expect(lacksForAccount({ ...typed, age: null })).toBe("signin.errAge");
  });
});

describe("an invitation to a seat", () => {
  it("is read out of its link, with its code or from before it had one", () => {
    expect(parseSeat("12-ABCDEFGH23456789")).toEqual({ id: "12", code: "ABCDEFGH23456789" });
    for (const rest of ["12", "12-"]) expect(parseSeat(rest)).toEqual({ id: "12", code: null });
    for (const rest of [null, "", "abc", "12-short", "12-ABCDEFGH23456789-x", "../12"]) expect(parseSeat(rest), String(rest)).toBeNull();
  });
  it("makes an account where the school's own door is shut, and is taken at a press once signed in", () => {
    const at = (me: Parameters<typeof TakeSeat>[0]["me"], start?: "notYours") =>
      renderToStaticMarkup(
        <I18nProvider dir="ltr">
          <TakeSeat port={sampleSource()} school={shut} seat={{ id: "12", code: "ABCDEFGH23456789" }} me={me} onSignedIn={nop} onMailed={nop} onOpened={nop} onTaken={nop} onSignOut={nop} onBack={nop} {...(start === undefined ? {} : { start })} />
        </I18nProvider>,
      );
    expect(at(null)).toContain(t("signin.make"));
    const me = { id: "1", name: "Kim", email: "kim@example.com", language: null, ageConfirmed: true, minor: false, certificateName: "initials", inSchool: false, guards: false } as const;
    expect(at(me)).toContain(t("seat.take"));
    expect(at(me)).not.toContain(t("seat.otherAddress"));
    expect(at(me, "notYours")).toContain(t("seat.otherAddress"));
  });
});
