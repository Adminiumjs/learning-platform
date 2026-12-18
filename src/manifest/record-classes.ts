/**
 * What the school keeps, and for how long (`recordClasses`, D28, SP21, LM24).
 *
 * Each class is swept by Adminium; the owner may change a period in Studio,
 * never what happens at its end. Money is kept for the tax years (and an
 * erasure leaves it until then); everything else has an education reason and
 * goes when its period ends. The sweep deletes a row's files with it, so a
 * recording's video goes with its row (D19, SP23).
 *
 * Recordings belong to a class, nobody's (D28): their class names no person
 * (LA22, Adminium 0.4.0-rc.17), and each goes the day after its `remove_on`,
 * which E7 sets from the school's `recordings_keep_days` (T18).
 */
import { l } from "./labels.ts";

/** `tables`: each table and the column linking its row to a person. */
const cls = (
  key: string,
  label: string,
  tables: Record<string, string>,
  keep: { n: number; unit: "days" | "months" | "years"; from: string },
  more: Record<string, unknown> = {},
) => ({
  key,
  label: l(label),
  tables: Object.keys(tables),
  person: tables,
  keep: { n: keep.n, unit: keep.unit, from: [keep.from] },
  then: "delete",
  ...more,
});

/** A class of rows that belong to no person (LA22): kept `n` units from `from`, then deleted with their files. */
const nobodys = (key: string, label: string, tables: string[], keep: { n: number; unit: "days" | "months" | "years"; from: string }) => ({
  key,
  label: l(label),
  tables,
  keep: { n: keep.n, unit: keep.unit, from: [keep.from] },
  then: "delete",
});

export const RECORD_CLASSES = [
  cls(
    "student-work",
    "Students' work and marks",
    { attempts: "person_id", submissions: "person_id", grades: "person_id" },
    { n: 3, unit: "years", from: "created_at" },
  ),
  cls("attendance-notes", "Absence notes", { absence_notes: "person_id" }, { n: 2, unit: "years", from: "created_at" }),
  cls("lesson-notes", "Lesson notes", { notes: "person_id" }, { n: 2, unit: "years", from: "created_at" }),
  cls("course-talk", "Questions and posts", { posts: "person_id", reports: "reporter_id" }, { n: 2, unit: "years", from: "created_at" }),
  cls("messages", "Messages with the school", { conversations: "person_id" }, { n: 2, unit: "years", from: "created_at" }),
  cls("report-cards", "Report cards", { report_cards: "person_id" }, { n: 10, unit: "years", from: "created_at" }),
  nobodys("recordings", "Class recordings", ["recordings"], { n: 1, unit: "days", from: "remove_on" }),
  cls("mail", "E-mails sent", { outbox: "person_id" }, { n: 1, unit: "years", from: "created_at" }),
  cls(
    "money",
    "Purchases, payments and withdrawals",
    { purchases: "buyer_id", withdrawals: "person_id" },
    { n: 10, unit: "years", from: "created_at" },
    { law: "tax" },
  ),
];
