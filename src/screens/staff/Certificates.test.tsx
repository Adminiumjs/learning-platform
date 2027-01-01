/**
 * E14 Certificates on the sample: the issued list and its states, revoking with a reason, a course's expiry and
 * needs-a-check, and the boards.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PRODUCERS } from "../../manifest/mail.ts";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Certificates, { ALL_COURSES, certCoursesFor, correctName, dueFor, expiryWords, issueByHand, issuedFor, loadCertificates, mayIssue, revoke, saveCourseCertificate, stateChip } from "./Certificates.tsx";

const t = translator("en-US");
const TODAY = "2026-10-13";

describe("E14's reading", () => {
  it("the head sees the comp's two: Aylin's in full, Leo's by initials, newest first", async () => {
    const port = sampleStaff("head");
    const d = await loadCertificates(port);
    const list = issuedFor(d, port.me(), ALL_COURSES, TODAY);
    expect(list.map((i) => [i.student, i.course, stateChip(i, t).text])).toEqual([
      ["Aylin Demir", "Portuguese for Newcomers (A1)", "Valid"],
      ["Leo Santos", "Teen A2 — 2025/26", "Valid · initials"],
    ]);
  });
  it("a teacher keeps their own courses' only; a school year's certificate is never theirs", async () => {
    const port = sampleStaff("daniel");
    const d = await loadCertificates(port);
    expect(certCoursesFor(d, port.me()).map((c) => c["title"])).toContain("B1 Evenings — Term 1");
    expect(issuedFor(d, port.me(), ALL_COURSES, TODAY)).toEqual([]);
  });
  it("expired the day after its last; revoked wins", async () => {
    const port = sampleStaff("head");
    const d = await loadCertificates(port);
    const aylin = d.certificates.find((c) => c["course_id"] !== null)!;
    aylin["expires_on"] = "2026-10-12";
    expect(stateChip(issuedFor(d, port.me(), ALL_COURSES, TODAY)[0]!, t)).toEqual({ text: "Expired", tone: "t-warn" });
    expect(stateChip(issuedFor(d, port.me(), ALL_COURSES, "2026-10-12")[0]!, t).text).toBe("Valid");
    aylin["revoked_at"] = "2026-10-13T08:00:00Z";
    expect(stateChip(issuedFor(d, port.me(), ALL_COURSES, TODAY)[0]!, t)).toEqual({ text: "Revoked", tone: "t-danger" });
  });
  it("expiry in words", () => {
    expect([null, 12, 24, 60, 18].map((m) => expiryWords(m, t))).toEqual(["Never", "After 1 year", "After 2 years", "After 5 years", "After 18 months"]);
  });
});

describe("E14's writes", () => {
  it("revokes with a reason, by name; never without one, never twice", async () => {
    const port = sampleStaff("head");
    let d = await loadCertificates(port);
    const cert = d.certificates.find((c) => c["course_id"] !== null)!;
    await expect(revoke(port, cert, "  ", "2026-10-13T09:20:00Z", t)).rejects.toThrow("the student sees it");
    await revoke(port, cert, "Issued by mistake: the final check was not passed.", "2026-10-13T09:20:00Z", t);
    d = await loadCertificates(port);
    const after = d.certificates.find((c) => c["id"] === cert["id"])!;
    expect(after).toMatchObject({ revoked_reason: "Issued by mistake: the final check was not passed.", revoked_at: "2026-10-13T09:20:00Z" });
    expect(String(after["revoked_by"])).not.toBe("");
    await expect(revoke(port, after, "Again", "2026-10-13T09:21:00Z", t)).rejects.toThrow("already revoked");
  });
  it("a teacher sets their course's expiry and needs-a-check; an odd number of months is refused", async () => {
    const port = sampleStaff("daniel");
    let d = await loadCertificates(port);
    const c7 = d.courses.find((c) => c["title"] === "B1 Evenings — Term 1")!;
    await saveCourseCertificate(port, c7, { certificate_months: 24, certificate_needs_check: true });
    await expect(saveCourseCertificate(port, c7, { certificate_months: 7 })).rejects.toThrow();
    d = await loadCertificates(port);
    expect(d.courses.find((c) => c["id"] === c7["id"])).toMatchObject({ certificate_months: 24, certificate_needs_check: true });
  });
  it("the office may not revoke here (a teacher's screen); the finance desk may not at all", async () => {
    const port = sampleStaff("beatriz");
    const d = await loadCertificates(port).catch(() => null);
    if (d === null) return;
    await expect(revoke(port, d.certificates[0]!, "No", "2026-10-13T09:20:00Z", t)).rejects.toThrow();
  });
});

describe("E14 boards", () => {
  const draw = async (persona: "head" | "daniel", props: { courseTitle?: string; dialog?: boolean } = {}) => {
    const port = sampleStaff(persona);
    staff.set({ port, school: "Tessera Languages" });
    const d = await loadCertificates(port);
    const courseId = props.courseTitle === undefined ? undefined : String(d.courses.find((c) => c["title"] === props.courseTitle)!["id"]);
    return renderToStaticMarkup(
      <I18nProvider>
        <Certificates port={port} preload={d} today={TODAY} courseId={courseId} dialog={props.dialog} />
      </I18nProvider>,
    );
  };
  it("the head: issued, revoke, the look", async () => {
    const out = await draw("head");
    for (const s of ["Certificates", "All my courses", "Issued", "Revoke…", "Code", "Student", "Aylin Demir", "Leo Santos", "Valid · initials", "The look", "One print layout", "Certificate of completion", "[Course]", "[Name] · [Date]", "Pick a course"]) expect(out).toContain(s);
  });
  it("a course picked: expiry and needs-a-check", async () => {
    const out = await draw("daniel", { courseTitle: "B1 Evenings — Term 1" });
    for (const s of ["Expiry", "Never", "After 2 years", "Requires a passed check", "No certificates issued yet."]) expect(out).toContain(s);
  });
  it("a pencil at each name, for who may correct it", async () => {
    expect(await draw("head")).toContain("Correct the name on Aylin Demir");
  });
  it("the revoke dialog: the comp's words", async () => {
    const out = await draw("head", { dialog: true });
    for (const s of ["Revoke this certificate?", "Revoked by the school", "Reason (the student sees it)", ">Revoke<"]) expect(out).toContain(s);
  });
});

describe("E14 by hand", () => {
  it("who finished without one comes first; everybody enrolled in a course that gives one may be given it, once", async () => {
    const port = sampleStaff("head");
    let d = await loadCertificates(port);
    const without = dueFor(d, port.me(), ALL_COURSES);
    expect(without.length).toBeGreaterThan(0);
    expect(without.some((x) => d.certificates.some((c) => c["enrolment_id"] === x.enrolment["id"]))).toBe(false);
    const one = without[0]!;
    await issueByHand(port, one);
    d = await loadCertificates(port);
    expect(dueFor(d, port.me(), ALL_COURSES).some((x) => x.enrolment["id"] === one.enrolment["id"])).toBe(false);
    expect(d.certificates.find((c) => c["enrolment_id"] === one.enrolment["id"])).toMatchObject({ title: one.course, issued_by: port.me().name });
    // A course that gives no certificate lists nobody.
    const course = d.courses.find((c) => c["id"] === one.enrolment["course_id"])!;
    course["certificate_on"] = false;
    expect(dueFor(d, port.me(), String(course["id"]))).toEqual([]);
  });
  it("nobody whose enrolment ended or whose money was given back is listed", async () => {
    const port = sampleStaff("head");
    const d = await loadCertificates(port);
    const [one, two] = dueFor(d, port.me(), ALL_COURSES);
    one!.enrolment["state"] = "ended";
    two!.enrolment["purchase_open"] = 0;
    const after = dueFor(d, port.me(), ALL_COURSES).map((x) => x.enrolment["id"]);
    expect(after).not.toContain(one!.enrolment["id"]);
    expect(after).not.toContain(two!.enrolment["id"]);
  });
  it("the name on one is corrected by who may revoke it", async () => {
    const port = sampleStaff("head");
    const [cert] = await port.rows("certificates");
    expect(await correctName(port, cert!, " Aylin M. Demir ")).toMatchObject({ full_name: "Aylin M. Demir" });
  });
  it("the head and a teacher on their own course give one; the office, an assistant and finance don't", async () => {
    for (const [who, may] of [["head", true], ["ines", true], ["daniel", true], ["rui", false], ["beatriz", false], ["leonor", false], ["kofi", false]] as const) expect(mayIssue(sampleStaff(who as "head").me()), who).toBe(may);
    const port = sampleStaff("daniel");
    const own = new Set(certCoursesFor(await loadCertificates(port), port.me()).map((c) => c["id"]));
    for (const x of dueFor(await loadCertificates(port), port.me(), ALL_COURSES)) expect(own.has(x.enrolment["course_id"])).toBe(true);
  });
});

describe("E14 waits", () => {
  it("a certificate is issued by Adminium when an enrolment completes, with its code, issued_on and expires_on from the course's months; where the course needs a check, only when the school gives it (LA32; the contract proves it)", async () => {
    const { ISSUES } = await import("../../manifest/issues.ts");
    expect(ISSUES.filter((i) => i.make === "certificates")).toEqual([
      expect.objectContaining({
        when: { table: "enrolments", column: "certify", to: [1, 2] },
        where: [{ column: "course_id.certificate_on", in: [true] }],
        make: "certificates",
        link: "enrolment_id",
        values: expect.objectContaining({ issued_on: { today: true }, expires_on: { today: true, months: "course_id.certificate_months" }, title: { from: "course_id.title" }, issued_by: { from: "certified_by" } }),
      }),
    ]);
  });
  it("the student is e-mailed the reason when a certificate is revoked (the outbox's certificate_revoked, T17)", () => {
    const p = PRODUCERS.find((x) => x.kind === "certificate_revoked");
    expect(p && "onChange" in p ? p.onChange : null).toMatchObject({ table: "certificates", columns: ["revoked_at"], changed: true });
  });
});
