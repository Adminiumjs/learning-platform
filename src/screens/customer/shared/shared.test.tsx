import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { offered, partOffered } from "../../../app/screens.ts";
import type { LegalShelf } from "../../../data/port.ts";
import { publicSource } from "../../../data/publicSource.ts";
import { ELLA_CODE } from "../../../data/sample.ts";
import { sampleSource } from "../../../data/sampleSource.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import { Help, HELP } from "./Help.tsx";
import { LegalEmpty, LegalLinks, LegalPage, PrivacyLine, ReferralConsent } from "./Legal.tsx";

const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const text = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&lt;/g, "<");

describe("P8 C the legal pages", () => {
  it("the sample's five texts, version 2 of 1 October 2026, in English", async () => {
    const shelf = await sampleSource().legal();
    expect(Object.keys(shelf.texts)).toEqual(["notice", "privacy", "terms", "withdrawal", "accessibility"]);
    const terms = text(html(<LegalPage kind="terms" shelf={shelf} />));
    expect(terms).toContain("TermsVersion 2 · 1 October 2026");
    expect(terms).toContain("How long a purchase lasts");
    expect(terms).not.toContain("doesn't translate");
  });
  it("Withdrawal ends with the online ways to withdraw and to cancel, when the build offers them", async () => {
    const shelf = await sampleSource().legal();
    expect(text(html(<LegalPage kind="withdrawal" shelf={shelf} onWithdraw={nop} onCancel={nop} />))).toContain("Withdraw onlineWithin 14 days, withdraw here, with or without an account. A membership can be cancelled here at any time. We confirm by e-mail at once.Withdraw from a purchaseCancel a contract");
    expect(text(html(<LegalPage kind="withdrawal" shelf={shelf} />))).not.toContain("Withdraw online");
  });
  it("C-ar: the owner's text in another language is marked as that language and said to be untranslated", () => {
    const shelf: LegalShelf = { version: 2, publishedAt: "2026-10-01T00:00:00Z", texts: { privacy: { body: "## O que guardamos\n\nO seu nome. (AMOSTRA)", language: "pt-PT" } } };
    const out = html(<LegalPage kind="privacy" shelf={shelf} />);
    expect(out).toContain('lang="pt-PT"');
    expect(text(out)).toContain("This text is written by the school in Portuguese. The app doesn't translate it.");
  });
  it("the owner's text is text, never HTML; a link goes only to a web or mail address", () => {
    const shelf: LegalShelf = { version: 1, publishedAt: null, texts: { terms: { body: "<b>bold</b> [write](mailto:a@example.com) [bad](javascript:alert(1))", language: null } } };
    const out = html(<LegalPage kind="terms" shelf={shelf} />);
    expect(out).not.toContain("<b>bold");
    expect(out).toContain('href="mailto:a@example.com"');
    expect(out).not.toContain("href=\"javascript");
  });
  it("C-acc-empty: the owner's preview of an empty page", () => {
    expect(text(html(<LegalEmpty kind="accessibility" studio="#" />))).toContain("Preview: not liveAccessibilityThis page is empty. Customers don't see a link to it until you write it.");
  });
  it("a connected build reads Adminium's four kinds; Accessibility waits on LA14", async () => {
    const client = { legal: async () => ({ version: 3, publishedAt: "2026-11-02T10:00:00Z", texts: { legal_notice: { body: "## Who\n\nUs", source: "own", language: "de-DE" }, privacy: { body: "  ", source: "own" }, withdrawal_info: { body: "## Right\n\n14 days", source: "server" } }, identity: null }) };
    const shelf = await publicSource(client as never).legal();
    expect(shelf).toEqual({ version: 3, publishedAt: "2026-11-02T10:00:00Z", texts: { notice: { body: "## Who\n\nUs", language: "de-DE" }, withdrawal: { body: "## Right\n\n14 days", language: null } } });
    expect(offered("legal", "public")).toBe(true);
    expect(partOffered("legal", "accessibility", "public")).toBe(true);
    expect(partOffered("legal", "accessibility", "sample")).toBe(true);
  });
});

describe("D the privacy lines", () => {
  it("a line links Privacy only when the band has it (P8 B: nothing points at an empty page)", () => {
    expect(text(html(<PrivacyLine>We keep it.</PrivacyLine>))).toBe("We keep it. Privacy");
    expect(text(html(<LegalLinks.Provider value={{ kinds: ["terms"], open: nop }}><PrivacyLine>We keep it.</PrivacyLine></LegalLinks.Provider>))).toBe("We keep it.");
  });
  it("the referral visitor's consent: the cookie only with a yes, after the click is kept on the server (D49)", async () => {
    expect(text(html(<ReferralConsent school="Tessera Languages" name="Ella" onAllow={nop} onRefuse={nop} />))).toContain("Tessera Languages knows you came from Ella's page. We set a cookie only if you allow it.AllowNo cookie");
    expect(await sampleSource().referrer(ELLA_CODE)).toBe("Ella");
    expect(await sampleSource().referrer("nobody")).toBeNull();
    expect(partOffered("home", "consent", "public")).toBe(true);
    // Live: the name is read by the code alone, and nothing is written until Allow.
    const calls: string[] = [];
    const fake = {
      list: async (ref: string, q: { code?: string }) => {
        calls.push(`list ${ref} ${String(q.code)}`);
        return q.code === ELLA_CODE ? { data: [{ id: 7, link_name: "Ella F." }] } : Promise.reject(Object.assign(new Error("no"), { status: 404 }));
      },
      create: async (ref: string, values: Record<string, unknown>) => {
        calls.push(`create ${ref} ${JSON.stringify(values)}`);
        return { id: 31 };
      },
    } as never;
    const live = publicSource(fake);
    expect(await live.referrer(ELLA_CODE.toLowerCase())).toBe("Ella");
    expect(await live.referrer("AF-NOBODY12345")).toBeNull();
    expect(calls.some((c) => c.startsWith("create"))).toBe(false);
    await live.allowReferral(ELLA_CODE);
    expect(calls.filter((c) => c.startsWith("create"))).toEqual(['create referrals {"affiliate_id":"7"}']);
  });
});

describe("P1 F Help", () => {
  it("five questions, one open at a time from a link", () => {
    const out = html(<Help open={1} />);
    expect((out.match(/<details/g) ?? []).length).toBe(HELP.length);
    expect((out.match(/<details[^>]*open/g) ?? []).length).toBe(1);
    expect(text(out)).toContain("How do I withdraw from a purchase or a membership?Inside 14 days of buying");
  });
});
