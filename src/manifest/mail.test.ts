/**
 * The school's e-mails (P6): every kind has its template in every language the words are written in, the producers fit
 * the engine's 64 (LA40), every mark a translator writes is expanded, and the mails the comps draw are sent or named as
 * waiting.
 */
import { describe, expect, it } from "vitest";

import { emailTemplates, fillMarks } from "./emails.ts";
import manifest from "../../manifest.json" with { type: "json" };
import { ALL_PRODUCERS, DELETABLE, KINDS, MAIL_WAITS, PRODUCERS, outbox, sourceOf, templateKey } from "./mail.ts";
import { MAIL_WORDS } from "./mail-words/index.ts";
import { EN_US } from "./mail-words/en-US.ts";

const templates = emailTemplates();
const texts = (value: unknown): string[] => (typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(texts) : typeof value === "object" && value !== null ? Object.values(value).flatMap(texts) : []);

describe("the outbox (P6)", () => {
  it("has a template for every kind, and a kind for every template (the office's summary is its rule's)", () => {
    expect(templates.map((t) => t.key).sort()).toEqual(KINDS.map(templateKey).sort());
    expect(Object.keys(outbox().kinds).sort()).toEqual([...KINDS].sort());
  });
  it("queues every kind, within the engine's 64 producers and 64 templates (LA40)", () => {
    expect(ALL_PRODUCERS.length).toBeLessThanOrEqual(64);
    expect(templates.length).toBeLessThanOrEqual(64);
    expect(new Set(ALL_PRODUCERS.map((p) => p.kind))).toEqual(new Set(KINDS));
  });
  it("ships every producer, those on rows staff may delete too: a mail lets go of a removed row (LA44)", () => {
    const deleted = new Set<string>();
    for (const role of (manifest as { roles: { permissions?: string[] }[] }).roles) for (const p of JSON.stringify(role).matchAll(/table:@([a-z_]+):delete/g)) deleted.add(p[1]!);
    // A course with a change notice has learners whose places keep it: it is never removed while a mail names it.
    deleted.delete("courses");
    const heard = new Set(ALL_PRODUCERS.map(sourceOf));
    expect([...DELETABLE].sort()).toEqual([...heard].filter((t) => deleted.has(t)).sort());
    expect(PRODUCERS).toEqual(ALL_PRODUCERS);
    expect(PRODUCERS.some((p) => DELETABLE.has(sourceOf(p)) && p.kind === "class_changed")).toBe(true);
  });
  it("is service mail: a class change reaches a student on the do-not-email list", () => {
    expect(new Set(Object.values(outbox().classes))).toEqual(new Set(["service"]));
  });
  it("leaves no translator's mark unexpanded, in any language", () => {
    for (const t of templates) for (const [tag, c] of Object.entries(t.locales)) for (const s of texts(c)) expect(s, `${t.key} ${tag}`).not.toMatch(/\{[A-Z]+\}/);
  });
  it("expands a mark the kind reads, and the ones every mail reads", () => {
    expect(fillMarks("{COURSE} · {SCHOOL} · {N}", "enrolled")).toBe("{{course.title}} · {{practice.school_name}} · {{recipient.first_name}}");
  });
  it("writes every language's words in the English's shape", () => {
    const shape = (o: unknown): string[] => (typeof o === "object" && o !== null ? Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [k] : shape(v).map((x) => `${k}.${x}`))) : []);
    for (const [tag, words] of Object.entries(MAIL_WORDS)) expect(shape(words), tag).toEqual(shape(EN_US));
  });
  it("keeps each language's marks: the same set as the English, word by word", () => {
    const marks = (s: string) => [...s.matchAll(/\{[A-Z]+\}/g)].map((m) => m[0]).sort();
    const flat = (o: unknown, at = ""): [string, string][] => (typeof o === "object" && o !== null ? Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${at}${k}`, v] as [string, string]] : flat(v, `${at}${k}.`))) : []);
    const en = new Map(flat(EN_US));
    for (const [tag, words] of Object.entries(MAIL_WORDS)) for (const [key, text] of flat(words)) expect(marks(text), `${tag} ${key}`).toEqual(marks(en.get(key) ?? ""));
  });
});

describe("who each mail reaches", () => {
  const of = (kind: string) => ALL_PRODUCERS.filter((p) => p.kind === kind);
  const path = (p: (typeof ALL_PRODUCERS)[number]) => ("each" in p ? `${p.each.from}>${p.each.through.map((h) => `${h.table}.${h.to}`).join(">")}` : "row");
  it("a class change: each member, and each member's guardians (L3)", () => {
    expect(of("class_changed").map(path)).toEqual(["class_id>class_members.person_id", "class_id>class_members.person_id>guardian_links.guardian_id"]);
  });
  it("a report card: the student, and their guardians (K1)", () => {
    expect(of("report_card").map(path)).toEqual(["row", "person_id>guardian_links.guardian_id"]);
  });
  it("an absence: the student's guardians only (K2)", () => {
    expect(of("absence").map(path)).toEqual(["person_id>guardian_links.guardian_id"]);
  });
  it("a guardian's invitation: the guardian, with a sign-in link that proves the mailbox (K3, SP3)", () => {
    expect(of("guardian_invite").map(path)).toEqual(["id>guardian_links.guardian_id"]);
    const en = templates.find((t) => t.key === templateKey("guardian_invite"))!.locales["en-US"]!;
    expect(en.blocks.find((b) => b.block === "email.button")?.data["url"]).toBe("{{signInLink}}");
  });
  it("a minor's purchase: each guardian of an active link, for any of them may answer (K5)", () => {
    // Nobody writes whom they ask: the student's page sends the offer alone. The first answer decides it.
    expect(of("approval_asked").map(path)).toEqual(["student_id>guardian_links.guardian_id"]);
  });
  it("a sold course's change (§327r): each learner whose place runs (B5)", () => {
    expect(of("course_changes").map(path)).toEqual(["id>enrolments.person_id"]);
  });
  it("a seat: the address the buyer typed, capped a day", () => {
    expect(of("seat_invite")).toMatchObject([{ recipient: { column: "email" }, dailyCap: 200 }]);
  });
  it("names no mail that waits: the office's summary (T7) is a digest rule (LA51)", () => {
    expect(Object.keys(MAIL_WAITS)).toEqual([]);
  });
  it("past 32 producers (LA40): a classmate's feedback to the work's author (L8), a saved course's new class (L5), guardians' copies of an announcement (L10)", () => {
    expect(of("peer_feedback").map(path)).toEqual(["peer_assignment_id>peer_assignments.submission_id>submissions.person_id"]);
    expect(of("saved_class_opens").map(path)).toEqual(["course_id>saved_courses.person_id"]);
    expect(of("announcement").map(path)).toContain("class_id>class_members.person_id>guardian_links.guardian_id");
    expect(of("announcement").map(path)).toContain("course_id>enrolments.person_id>guardian_links.guardian_id");
  });
  it("by the clock (LA41): a class the day before (L2), work the day before it is due (L6), the guardian's Monday (K4)", () => {
    expect(of("class_tomorrow")).toMatchObject([{ before: { table: "sessions", at: "starts_at", lead: { at: "17:00" } } }]);
    expect(of("class_tomorrow").map(path)).toEqual(["class_id>class_members.person_id"]);
    expect(of("work_due")).toMatchObject([{ before: { table: "assignments", at: "due_at" } }]);
    expect(of("work_due").map(path)).toEqual(["course_id>enrolments.person_id"]);
    expect(of("guardian_week")).toMatchObject([{ every: { table: "guardian_links", day: "monday", at: "07:00", where: { column: "state", eq: "active" } } }]);
  });
  it("to staff (LA42): each morning a course's teachers and instructor hear what waits (T1, T2); a report its teachers (T3); a review the instructor (T4)", () => {
    const to = (kind: string) => of(kind).map((p) => ("staff" in p ? JSON.stringify(p.staff) : "none"));
    for (const kind of ["questions_waiting", "to_grade", "post_reported", "course_reviewed"]) expect(to(kind).every((s) => s !== "none" && s.includes('"column":"user_id"')), kind).toBe(true);
    expect(to("questions_waiting").some((s) => s.includes("course_staff"))).toBe(true);
    expect(to("questions_waiting").some((s) => s.includes("instructor_id"))).toBe(true);
    expect(to("post_reported")[0]).toContain('"from":"post_id"');
  });
});
