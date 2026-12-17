/**
 * O4 Instructors on the sample: the staff and their second factor (CD210), the review queue (D50), share rules that
 * end and start rather than change (D58), a hand-over that leaves what the receiver already holds, and the board.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff, type Persona } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Instructors, { handOver, handOverPlan, inviteStaff, loadInstructors, review, roleLabel, rulesInForce, setShare } from "./Instructors.tsx";

const t = translator("en-US");

describe("O4's reading", () => {
  it("names the owner who heads the school as the comp does", async () => {
    const d = await loadInstructors(sampleStaff("head"));
    expect(d.staff.map((s) => roleLabel(s, "ines", t))).toEqual(["Owner and head", "Office", "Finance", "Teacher", "Teacher", "Teacher", "Teacher", "Assistant", "Open-teaching instructor"]);
  });
  it("keeps only the share rules in force", async () => {
    const d = await loadInstructors(sampleStaff("head"));
    expect(rulesInForce(d.shareRules, "2026-10-13T12:00:00.000Z")).toHaveLength(1);
    expect(rulesInForce([{ ...d.shareRules[0]!, until_at: "2026-10-01T00:00:00.000Z" }], "2026-10-13T12:00:00.000Z")).toHaveLength(0);
  });
  it("plans a hand-over, leaving what the receiver already teaches", async () => {
    const d = await loadInstructors(sampleStaff("rui"));
    // Daniel (4) → Sofia (5): both teach B1 Evenings, so it stays with Daniel.
    const plan = handOverPlan(d, "4", "5");
    expect(plan.classes).toEqual([]);
    expect(plan.kept.map((r) => r["class_id"] ?? r["course_id"])).toContain(1);
    // Marta (6) → Tomás (7): Teen B1 moves.
    expect(handOverPlan(d, "6", "7").classes.map((r) => r["class_id"])).toEqual([2]);
  });
});

describe("O4's writes", () => {
  it("the head sends a course back, or approves it", async () => {
    const port = sampleStaff("head");
    const [c] = (await port.rows("courses")).filter((x) => String(x["title"]).startsWith("Pronunciation Lab"));
    expect(await review(port, { ...c!, state: "review" }, false)).toMatchObject({ state: "draft" });
    expect(await review(port, c!, true)).toMatchObject({ state: "published" });
    await expect(review(sampleStaff("rui"), c!, true)).rejects.toThrow();
  });
  it("a share changes from now: the old rule ends, a new one starts", async () => {
    const port = sampleStaff("head");
    const [rule] = await port.rows("share_rules");
    await expect(setShare(port, rule!, "120", t)).rejects.toThrow("A share is a percent from 0 to 100.");
    const next = await setShare(port, rule!, "55", t);
    expect(next).toMatchObject({ percent: 55, course_id: rule!["course_id"], staff_id: rule!["staff_id"] });
    const rows = await port.rows("share_rules");
    expect(rows.find((r) => r["id"] === rule!["id"])!["until_at"]).not.toBeNull();
    expect(rulesInForce(rows, new Date(Date.now() + 1000).toISOString()).map((r) => Number(r["percent"]))).toEqual([55]);
  });
  it("hands Marta's class to Tomás", async () => {
    const port = sampleStaff("rui");
    const d = await loadInstructors(port);
    await handOver(port, handOverPlan(d, "6", "7"), "7");
    expect((await port.rows("class_staff")).find((r) => r["class_id"] === 2)).toMatchObject({ staff_id: 7 });
  });
  it("only the owner adds staff (DT16-1)", async () => {
    const v = { name: "Ana Prates", email: "ana.prates@example.com", kind: "teacher" };
    expect(await inviteStaff(sampleStaff("ines"), v, t)).toMatchObject({ name: "Ana Prates", kind: "teacher", active: true });
    await expect(inviteStaff(sampleStaff("head"), v, t)).rejects.toThrow();
    await expect(inviteStaff(sampleStaff("ines"), { ...v, email: "nope" }, t)).rejects.toThrow("Give an e-mail address they read.");
  });
});

const draw = async (persona: Persona) => {
  const port = sampleStaff(persona);
  staff.set({ port, school: "Tessera" });
  const d = await loadInstructors(port);
  return renderToStaticMarkup(
    <I18nProvider>
      <Instructors port={port} preload={{ ...d, courses: d.courses.map((c) => (String(c["title"]).startsWith("Pronunciation Lab") ? { ...c, state: "review" } : c)) }} />
    </I18nProvider>,
  );
};

describe("O4 board", () => {
  it("draws the comp as the head, without Invite staff", async () => {
    const out = await draw("head");
    for (const s of ["All of Tessera", "Staff", "Inês Carvalho", "Owner and head", "Kofi Mensah", "Open-teaching instructor", "Not set — their role can’t be used until they set it", "A second factor is required for staff who reach minors or money."]) expect(out).toContain(s);
    for (const s of ["Review queue", "Pronunciation Lab", "Sent back to review after an edit", "Review", "Share rules", "Pronunciation Lab: English sounds → Kofi Mensah:", "50%", "of net of VAT and the provider fee.", "Applications to teach", "None waiting.", "Hand over classes", "Hand over…"]) expect(out).toContain(s);
    expect(out).not.toContain("Invite staff");
  });
  it("the owner gets Invite staff", async () => {
    expect(await draw("ines")).toContain("Invite staff");
  });
});
