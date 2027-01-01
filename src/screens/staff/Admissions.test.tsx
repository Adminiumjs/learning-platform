/**
 * O3 Admissions on the sample, as the office: the links by state (D45), the check that makes a minor's link active,
 * the office's enrolment (the age gate, an outside payment, D4), applications decided or asked about, and the board.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sampleStaff.ts";
import { staff } from "../../staff/state.ts";
import Admissions, { importStudents, ageOn, askMore, confirmLink, decide, enrol, linkView, loadAdmissions, maskEmail, openClasses, priceOf, type Tab } from "./Admissions.tsx";

const t = translator("en-US");

describe("O3's reading", () => {
  it("ages from a birth date, on the school's day", () => {
    expect(ageOn("2010-03-14", "2026-10-13")).toBe(16);
    expect(ageOn("2010-10-14", "2026-10-13")).toBe(15);
    expect(ageOn(null, "2026-10-13")).toBeNull();
  });
  it("reads each link as the comp: active, the office's, the adult student's, ended", async () => {
    const d = await loadAdmissions(sampleStaff("rui"));
    const view = (id: number) => {
      const l = d.links.find((x) => x["id"] === id)!;
      return linkView(l, d.people.find((p) => p["id"] === l["student_id"]));
    };
    expect(view(1)).toEqual({ key: "active" });
    expect(view(3)).toEqual({ key: "office" });
    expect(view(4)).toEqual({ key: "student", student: "Joana" });
    expect(view(5)).toMatchObject({ key: "ended", by: "student" });
  });
  it("offers this year's classes, with a price only where the course is on sale", async () => {
    const d = await loadAdmissions(sampleStaff("rui"));
    const open = openClasses(d, "2026-10-13");
    expect(open.map((c) => c["name"])).toEqual(["B1 Evenings", "Teen B1", "Teen B2", "German A2 Intensive"]);
    expect(priceOf(d, open[0])).toBe(420);
    expect(priceOf(d, open[1])).toBeNull();
    expect(maskEmail("maya.costa@example.com")).toBe("m…@example.com");
  });
});

describe("O3's writes, as the office", () => {
  it("a minor's link goes active only with the check, and says how — never the code", async () => {
    const port = sampleStaff("rui");
    const d = await loadAdmissions(port);
    const maya = d.links.find((l) => l["id"] === 3)!;
    await expect(confirmLink(port, maya, "letter", "", t)).rejects.toThrow("Type the code read back to you.");
    const row = await confirmLink(port, maya, "letter", "K7P-29Q", t);
    expect(row).toMatchObject({ state: "active", office_check: "code on a letter", office_confirmed_by: "rui" });
    expect(JSON.stringify(row)).not.toContain("K7P");
    await expect(confirmLink(port, { ...maya, state: "active" }, "person", "", t)).rejects.toThrow("This link isn’t waiting for the office.");
  });
  it("enrols: refuses the under-age and the enrolled, records an outside payment, invites a new person", async () => {
    const port = sampleStaff("rui");
    const d = await loadAdmissions(port);
    const id = (name: string) => String(d.people.find((p) => p["name"] === name)!["id"]);
    await expect(enrol(port, d, { personId: id("Leo Santos"), name: "", email: "", classId: "2", paid: "none", amount: "" }, t)).rejects.toThrow("Leo Santos is already enrolled in this course.");
    const young = { ...d, people: d.people.map((p) => (p["name"] === "Leo Santos" ? { ...p, birth_date: "2012-01-01" } : p)) };
    await expect(enrol(port, young, { personId: id("Leo Santos"), name: "", email: "", classId: "4", paid: "none", amount: "" }, t)).rejects.toThrow("Leo Santos is under 16, the school’s minimum age.");
    await expect(enrol(port, d, { personId: id("Samir Haddad"), name: "", email: "", classId: "1", paid: "bank", amount: "" }, t)).rejects.toThrow("Give the amount paid.");
    const r = await enrol(port, d, { personId: id("Samir Haddad"), name: "", email: "", classId: "1", paid: "bank", amount: "420" }, t);
    expect(r.payment).toMatchObject({ amount: 420, method: "bank" });
    expect(r.payment!["purchase_id"] ?? null).toBeNull();
    expect(r.enrolment).toMatchObject({ way: "office", written_by: "staff", class_id: 1, course_id: 7, state: "active" });
    const n = await enrol(port, d, { personId: null, name: "Inês Novo", email: "ines.novo@example.com", classId: "4", paid: "none", amount: "" }, t);
    expect(n.person).toMatchObject({ state: "invited", email: "ines.novo@example.com" });
    expect(n.payment).toBeNull();
  });
  it("decides an application and asks for more in a conversation", async () => {
    const port = sampleStaff("rui");
    const [app] = await port.rows("applications");
    expect(await decide(port, app!, "accepted")).toMatchObject({ state: "accepted", decided_by: "rui" });
    const conv = await askMore(port, app!, "Your application", "Which evenings suit you?", t);
    expect(conv).toMatchObject({ person_id: 9, subject: "Your application" });
    expect((await port.rows("conversation_messages")).at(-1)).toMatchObject({ conversation_id: conv["id"], from: "staff", body: "Which evenings suit you?" });
  });
  it("Kofi, an instructor, may do none of it", async () => {
    const [app] = await sampleStaff("rui").rows("applications");
    await expect(decide(sampleStaff("kofi"), app!, "accepted")).rejects.toThrow();
    await expect(sampleStaff("kofi").rows("guardian_links")).rejects.toThrow();
  });
});

const draw = async (tab: Tab = "applications", persona: "rui" | "head" = "rui") => {
  const port = sampleStaff(persona);
  staff.set({ port, school: "Tessera Languages" });
  return renderToStaticMarkup(
    <I18nProvider>
      <Admissions port={port} preload={await loadAdmissions(port)} tab={tab} />
    </I18nProvider>,
  );
};

describe("O3 board", () => {
  it("draws the comp's three cards on the first tab", async () => {
    const out = await draw();
    for (const s of ["Applications", "Enrol", "Import", "Invitations", "Guardian links", "Samir Haddad", "B1 Evenings — Term 2", "Current level", "A2, self-assessed", "Accept", "Decline", "Ask for more"]) expect(out).toContain(s);
    for (const s of ["Carla Santos", "Leo Santos · 16", "Clara Santos · 16", "Maya Costa · 17", "Waiting for the office", "Confirm…", "Waiting for Joana", "Ended by Joana Sun 20 Sep", "There is no way to make a link active without the check outside the app."]) expect(out).toContain(s);
    for (const s of ["Offline enrolment", "Person", "Class", "Outside Adminium · bank transfer", "Shown as “Recorded by the office · bank transfer”.", "The age gate applies: 16 or over."]) expect(out).toContain(s);
    expect(out.indexOf("Waiting for the office")).toBeLessThan(out.indexOf("Waiting for Joana"));
  });
  it("names who signed in and said they are too young, until the school has decided", async () => {
    const port = sampleStaff("rui");
    const d = await loadAdmissions(port);
    const draw = () => renderToStaticMarkup(<I18nProvider><Admissions port={port} preload={d} /></I18nProvider>);
    expect(draw()).not.toContain("said they are younger");
    const kid = d.people.find((p) => p["name"] === "Leo Santos")!;
    Object.assign(kid, { too_young: true, age_confirmed: false });
    expect(draw()).toMatch(/said they are younger[^<]*Leo Santos/);
    // Old enough after all, they say later: the school still hears of both answers, until it has settled which is right.
    kid["age_confirmed"] = true;
    expect(draw()).not.toContain("said they are younger");
    expect(draw()).toMatch(/gave two answers[^<]*Leo Santos/);
    kid["too_young"] = false;
    expect(draw()).not.toContain("gave two answers");
    Object.assign(kid, { too_young: true, state: "blocked" });
    expect(draw()).not.toMatch(/gave two answers|said they are younger/);
  });
  it("the import tab takes a file of students and a file of what each owns (LA11)", async () => {
    const out = await draw("import");
    for (const s of ["Import students", "Students", "What each owns", "Check the files"]) expect(out).toContain(s);
  });
  it("imports students as invited, once each, and what each owns by the course's code; a line naming no course is refused", async () => {
    const port = sampleStaff("rui");
    const before = (await port.rows("people")).length;
    const course = (await port.rows("courses"))[0]!;
    const known = (await port.rows("people")).find((p) => typeof p["email"] === "string")!;
    const students = `name,email,language\nNew Student,new.student@example.com,pt-PT\n${String(known["name"])},${String(known["email"])},en-US\n`;
    const owns = `email,course\nnew.student@example.com,${String(course["code"])}\nnew.student@example.com,NO-SUCH\n`;
    const dry = await importStudents(port, students, owns, false, "2026-10-13T09:00:00.000Z");
    expect([dry.people?.valid, dry.owns?.valid, dry.owns?.invalid]).toEqual([2, 0, 2]);
    const done = await importStudents(port, students, "", true, "2026-10-13T09:00:00.000Z");
    expect(done.people?.done).toEqual({ inserted: 1, skipped: 1, alreadyHere: 1 });
    const people = await port.rows("people");
    expect(people.length).toBe(before + 1);
    expect(people.find((p) => p["email"] === "new.student@example.com")).toMatchObject({ name: "New Student", state: "invited" });
    const owned = await importStudents(port, "", owns, true, "2026-10-13T09:00:00.000Z");
    expect([owned.owns?.valid, owned.owns?.invalid, owned.owns?.done?.inserted]).toEqual([1, 1, 1]);
    expect(owned.owns?.issues[0]?.message).toContain("NO-SUCH");
  });
});
