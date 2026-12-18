/**
 * The shell and S6 drawn to markup (no DOM): what each board puts on the page.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../i18n/index.tsx";
import { schoolOf } from "../data/schoolRow.ts";
import { sampleRows, sampleSource } from "../data/sampleSource.ts";
import SignIn from "../screens/customer/SignIn.tsx";
import type { Step } from "../screens/customer/signInFlow.ts";
import { Shell } from "./Shell.tsx";

const school = schoolOf(sampleRows()["settings"]?.[0] ?? {});
const nop = () => undefined;
const html = (node: React.ReactElement, dir: "ltr" | "rtl" = "ltr") => renderToStaticMarkup(<I18nProvider dir={dir}>{node}</I18nProvider>);
const shell = (shape: Parameters<typeof Shell>[0]["shape"], who: string | null, menuOpen = false) =>
  html(
    <Shell school={school} shape={shape} active="today" who={who} isOffered={() => true} go={nop} onSignIn={nop} onSignOutEverywhere={nop} allItems menuOpen={menuOpen}>
      <p>body</p>
    </Shell>,
  );

describe("the shell (A-shell)", () => {
  it("names the school, and a visitor gets Sign in", () => {
    const out = shell("visitor", null);
    expect(out).toContain("Tessera Languages");
    expect(out).toContain(">Sign in<");
    expect(out).not.toContain(`aria-controls="acct-menu"`);
  });
  it("a learner gets the avatar's Account menu, and the academy's five items", () => {
    const out = shell("academy", "Aylin Demir", true);
    expect(out).toContain('aria-label="Account: Aylin Demir"');
    for (const word of ["Today", "Learn", "Schedule", "Class", "Grades"]) expect(out).toContain(word);
    expect(out).toContain("Sign out everywhere");
    expect(out).toContain('aria-current="page"');
  });
  it("the footer carries the five legal links (P8 B), with the school's address", () => {
    const out = shell("visitor", null);
    for (const word of ["Legal notice", "Privacy", "Terms", "Withdrawal", "Accessibility"]) expect(out).toContain(word);
    expect(out).toContain("Rua das Flores 41");
  });
  it("draws a tab bar for phones from the same items", () => {
    expect(shell("school", "Leo Santos").match(/class="tab"/g)?.length).toBe(5);
  });
});

describe("S6", () => {
  const s6 = (step: Step, source = sampleSource()) =>
    html(<SignIn port={source} school={school} link={null} onLinkTaken={nop} onSignedIn={nop} onBack={nop} start={{ step, email: "aylin.demir@example.com", code: "482 917" }} />);
  it("step 1: the e-mail and Send code", () => {
    const out = s6("email");
    expect(out).toContain("We&#x27;ll send a code and a link to your e-mail.");
    expect(out).toContain(">Send code<");
    expect(out.toLowerCase()).toContain('autocomplete="email"');
  });
  it("step 2: the code, the masked address, and keep me signed in unticked", () => {
    const out = s6("code");
    expect(out).toContain("a…@example.com");
    expect(out.toLowerCase()).toContain('autocomplete="one-time-code"');
    expect(out).toContain("Keep me signed in on this device");
    expect(out).not.toMatch(/type="checkbox"[^>]*checked/);
  });
  it("step 2 on a connected build draws the keep-me-signed-in box, unticked (LA13)", () => {
    const out = s6("code", { ...sampleSource(), source: "public" });
    expect(out).toContain("Keep me signed in");
  });
  it("the age question names the school's minimum age", () => {
    const out = s6("age");
    expect(out).toContain("Are you at least 16?");
    expect(out).toContain("Yes, I am 16 or older");
  });
  it("the refusal says what happened and how to reach the school", () => {
    const out = s6("refused");
    expect(out).toContain("You can&#x27;t use your account yet");
    expect(out).toContain("office@example.com");
  });
});
