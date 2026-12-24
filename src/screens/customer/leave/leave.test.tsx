/**
 * Withdrawing and cancelling with no sign-in: what each page asks for and nothing more, what is wrong with a field, the
 * receipt, the two links at the foot of every page, and that a page says the same whoever sent it.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { offered } from "../../../app/screens.ts";
import { sampleRows, sampleSource } from "../../../data/sampleSource.ts";
import { schoolOf } from "../../../data/schoolRow.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import { SURFACE_NAV } from "../../../surface-nav.ts";
import { Cancel, wrongCancellation } from "./Cancel.tsx";
import { NotSent } from "./parts.tsx";
import { Withdraw, wrongWithdrawal } from "./Withdraw.tsx";

const school = schoolOf(sampleRows()["settings"]![0]!);
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const text = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
const port = sampleSource();

describe("withdrawing with no sign-in", () => {
  it("asks a stranger for a name, the contract in their words and an address, and has one button for it", () => {
    const out = html(<Withdraw port={port} school={school} me={null} />);
    expect([...out.matchAll(/<input id="([^"]+)"/g)].map((m) => m[1])).toEqual(["wd-name", "wd-contract", "wd-email"]);
    expect([...out.matchAll(/type="submit"[^>]*>(.*?)<\/button>/g)].map((m) => text(m[1]!))).toEqual(["Confirm withdrawal"]);
    expect(text(out)).toContain("without giving a reason. You need no account for this.");
    expect(out).not.toContain('value="Aylin');
  });
  it("finds the name and address of somebody signed in typed already", async () => {
    const me = (await sampleSource({ as: "aylin.demir@example.com" }).me())!;
    const out = html(<Withdraw port={port} school={school} me={me} />);
    expect(out).toContain('value="Aylin Demir"');
    expect(out).toContain('value="aylin.demir@example.com"');
  });
  it("says which field is wrong, and why", () => {
    expect(wrongWithdrawal({ name: "", contract: "", email: "" })).toEqual({ name: "leave.errName", contract: "leave.errContract", email: "signin.errEmail" });
    expect(wrongWithdrawal({ name: "Nora Kay", contract: "see https://example.com", email: "nora@example.com" })).toEqual({ contract: "leave.errPlain" });
    expect(wrongWithdrawal({ name: "Nora Kay", contract: "0123456789012", email: "nora@example.com" })).toEqual({ contract: "leave.errDigits" });
    expect(wrongWithdrawal({ name: "Nora Kay", contract: "Teen B1", email: "nora@example.com" })).toEqual({});
  });
  it("shows the receipt: the moment on the school's clock, the number, what was typed, the address half hidden", () => {
    const out = html(<Withdraw port={port} school={school} me={null} sent={{ name: "Nora Kay", contract: "Teen B1", email: "nora.kay@example.com", number: "WD-1001", receivedAt: "2026-10-13T08:20:00.000Z" }} />);
    // 08:20 UTC is 09:20 in Lisbon.
    for (const s of ["We received your withdrawal", "09:20", "WD-1001", "Nora Kay", "Teen B1", "within 14 days", "Print or save as PDF"]) expect(text(out)).toContain(s);
    expect(out).not.toContain("nora.kay@example.com");
    // The classroom's print sheet hides everything but this.
    expect(out).toContain("data-printing");
  });
  it("the sample answers with a number; the same press again is the same withdrawal", async () => {
    const form = { name: "Nora Kay", contract: "Teen B1", email: "nora@example.com" };
    const first = await port.withdrawNotice(form, "en-US", "k1");
    expect(first).toMatchObject({ ...form, number: "WD-1001" });
    expect((await port.withdrawNotice(form, "en-US", "k1")).number).toBe("WD-1001");
    expect((await port.withdrawNotice(form, "en-US", "k2")).number).toBe("WD-1002");
  });
});

describe("cancelling with no sign-in", () => {
  it("asks for the type, the name, the address, the membership and the end, with one button and no offer", () => {
    const out = html(<Cancel port={port} school={school} me={null} example="Library" />);
    expect([...out.matchAll(/<input id="([^"]+)"/g)].map((m) => m[1])).toEqual(["cn-name", "cn-email", "cn-contract"]);
    for (const s of ["Ordinary", "Extraordinary, for a serious reason", "For example Library", "As early as possible"]) expect(text(out)).toContain(s);
    expect([...out.matchAll(/type="submit"[^>]*>(.*?)<\/button>/g)].map((m) => text(m[1]!))).toEqual(["Cancel now"]);
  });
  it("asks for a reason only of an extraordinary one, and for a day only where a day is wished", () => {
    const typed = { kind: "ordinary" as const, reason: "", name: "Nora Kay", email: "nora@example.com", onDay: false, day: "" };
    expect(wrongCancellation(typed)).toEqual({});
    expect(wrongCancellation({ ...typed, kind: "extraordinary" })).toEqual({ reason: "leave.errReason" });
    expect(wrongCancellation({ ...typed, onDay: true })).toEqual({ endsOn: "leave.errDay" });
    expect(wrongCancellation({ ...typed, name: "", email: "nora" })).toEqual({ name: "leave.errName", email: "signin.errEmail" });
  });
  it("shows what was sent and when; the school decides on an extraordinary one", async () => {
    const sent = await port.cancelByForm({ kind: "extraordinary", reason: "Moved away", name: "Nora Kay", email: "nora@example.com", contract: "Library", endsOn: "2026-11-30" }, "en-US");
    const out = text(html(<Cancel port={port} school={school} me={null} sent={sent} />));
    for (const s of ["We received your cancellation", "Moved away", "Library", "30 Nov 2026", "n…@example.com", "We will look at your reason"]) expect(out).toContain(s);
  });
});

describe("reaching them", () => {
  it("both have an address of their own and are offered to a visitor on a live school", () => {
    const at = (view: string) => SURFACE_NAV.find((e) => e.view === view)!;
    expect([at("withdraw").path, at("cancel").path]).toEqual(["withdraw", "cancel"]);
    expect([offered("withdraw", "public"), offered("cancel", "public")]).toEqual([true, true]);
  });
  it("a message that did not arrive says where else to write, when the school has an address", () => {
    expect(text(html(<NotSent why="away" school={{ ...school, email: "office@example.com" }} />))).toContain("write to office@example.com: an e-mail counts too");
    expect(text(html(<NotSent why="often" school={{ ...school, email: null }} />))).toBe("Too many of these were sent. Try again later.");
  });
});
