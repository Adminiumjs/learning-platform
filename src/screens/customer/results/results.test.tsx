import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { codeOfQr } from "../../../app/ResultsRoutes.tsx";
import { sampleRows, sampleSource } from "../../../data/sampleSource.ts";
import { schoolOf } from "../../../data/schoolRow.ts";
import { I18nProvider } from "../../../i18n/index.tsx";
import Check, { CheckResult } from "./Check.tsx";
import Grades, { initialsOf, markWords } from "./Grades.tsx";
import ReportCard from "./ReportCard.tsx";

const rows = sampleRows();
const school = schoolOf(rows["settings"]![0]!);
const nop = () => undefined;
const html = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const text = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
const aylin = () => sampleSource({ as: "aylin.demir@example.com" });
const leo = () => sampleSource({ as: "leo.santos@example.com" });

describe("S14: grades and certificates", () => {
  it("Aylin's B1 marks on the course's percent scale, the final not yet, the essay waiting", async () => {
    const b1 = (await aylin().grades()).find((g) => g.title === "B1 Evenings — Term 1")!;
    expect([b1.scale, b1.passMark, b1.categories.map((c) => `${c.name} ${String(c.weight)}`)]).toEqual(["percent", 60, ["Homework 30", "Quizzes 30", "Final 40"]]);
    expect(b1.items.map((i) => i.mark)).toEqual([78, 85, 82, 80, 72, 88, null]);
    expect(b1.waiting).toEqual(["Unit 4 check"]);
    const certs = await aylin().certificates();
    const out = text(html(<Grades school={school} grades={[b1]} certificates={certs} reportCards={[]} name="Aylin Demir" checkAt="tessera.example/check" printing={null} onPrint={nop} onLinkedIn={nop} onCopy={nop} onReport={nop} />));
    expect(out).toContain("Percent · pass 60");
    expect(out).toContain("FinalFinalNot yet");
    expect(out).toContain("Unit 4 check: the essay is waiting for a grade.");
    // T18: the weighted result so far, the rule E15 shows Daniel (lib/gradebook.ts).
    expect(out).toContain("So far, by the weights of what is marked: 80.8%");
    expect(out).toContain("Portuguese for Newcomers (A1)Aylin Demir · 28 Sep 2026");
    expect(out).toContain("Check it at tessera.example/check · CRT-");
    expect(out).toContain("Copy check link");
  });
  it("Leo's school course is on 0–20 with pass 10, and his report card prints as P1 S14r", async () => {
    expect((await leo().grades()).map((g) => [g.scale, g.passMark])).toEqual([["twenty", 10]]);
    const [card] = await leo().reportCards();
    expect([card!.title, card!.className, card!.scale, card!.passMark, card!.attendance, card!.teacher]).toEqual(["2025/26 · Term 3 · Teen A2", "Teen A2", "twenty", 10, 96, "Marta Ferreira"]);
    const out = text(html(<ReportCard school={school} card={card!} student="Leo Santos" onPrint={nop} onBack={nop} />));
    expect(out).toContain("Leo Santos · Teen A2");
    expect(out).toContain("Scale 0–20 · pass 10");
    expect(out).toContain("Speaking15 / 20Speaks with confidence in pairs.");
    expect(out).toContain("Promoted to Teen B1");
    expect(out).toContain("Marta Ferreira · Published 10 Jul 2026");
  });
  it("draws marks and initials as the comps do", () => {
    expect([markWords(78, 100, "percent"), markWords(15, 20, "twenty"), markWords(7, null, "percent")]).toEqual(["78%", "15 / 20", "7%"]);
    expect(initialsOf("Leo  Santos")).toBe("L. S.");
  });
  it("the draft report card is not shown", async () => {
    expect((await leo().reportCards()).map((c) => c.title)).toHaveLength(1);
  });
});

describe("S22: the certificate check", () => {
  it("anyone can check a code: valid with the name as the student chose it", async () => {
    const code = (await aylin().certificates())[0]!.code!;
    const check = (await sampleSource().checkCertificate(code.toLowerCase()))!;
    expect(check).toMatchObject({ courseTitle: "Portuguese for Newcomers (A1)", issuedOn: "2026-09-28", revokedAt: null, name: "Aylin Demir", initials: false });
    const out = text(html(<Check school={school} code={code} state={{ kind: "found", check }} onCode={nop} onCheck={nop} />));
    expect(out).toContain("ValidCertificate of completion");
    expect(out).toContain("NameAylin Demir");
    expect(out).not.toContain("Scan a QR code");
  });
  it("a minor's certificate shows initials; a revoked one says so; a wrong code finds nothing", async () => {
    const leoCode = String(rows["certificates"]!.find((c) => c["course_id"] === null)?.["code"]);
    const minor = (await sampleSource().checkCertificate(leoCode))!;
    expect([minor.name, minor.initials]).toEqual(["L. S.", true]);
    expect(text(html(<CheckResult school={school} check={minor} />))).toContain("L. S. · The student chose to show initials.");
    expect(text(html(<CheckResult school={school} check={{ ...minor, revokedAt: "2026-10-02T09:00:00.000Z" }} />))).toContain("Revoked by the school on 2 Oct 2026.");
    expect(await sampleSource().checkCertificate("CRT-0000000099")).toBeNull();
    expect(text(html(<Check school={school} code="x" state={{ kind: "unknown" }} onCode={nop} onCheck={nop} onScan={nop} />))).toContain("No certificate with this code.");
  });
  it("leaves the Name row out where the source cannot say it yet", () => {
    const out = text(html(<CheckResult school={school} check={{ title: "T", courseTitle: "C", issuedOn: "2026-09-28", expiresOn: null, revokedAt: null, name: null, initials: false }} />));
    expect(out).not.toContain("Name");
  });
  it("reads the code out of a QR's check link", () => {
    expect([codeOfQr("https://tessera.example/c/check/CRT-0000000001"), codeOfQr(" CRT-0000000002 ")]).toEqual(["CRT-0000000001", "CRT-0000000002"]);
  });
});
