/**
 * What the school keeps, and for how long (`recordClasses`, D28, SP21, LM24).
 *
 * Each class is swept by Adminium; the owner may change a period in Studio,
 * never what happens at its end. Money is kept for the tax years (and an
 * erasure leaves it until then); everything else has an education reason and
 * goes when its period ends. The sweep deletes a row's files with it, so a
 * recording's video goes with its row (D19, SP23).
 *
 * Recordings are not here yet: a record class needs a person column on every
 * table, and a recording is a class's, nobody's. Plan 92 asks the engine for a
 * class of rows with no person (LA22); until then `remove_on` is shown
 * and the office removes them.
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
  cls("mail", "E-mails sent", { outbox: "person_id" }, { n: 1, unit: "years", from: "created_at" }),
  cls(
    "money",
    "Purchases, payments and withdrawals",
    { purchases: "buyer_id", withdrawals: "person_id" },
    { n: 10, unit: "years", from: "created_at" },
    { law: "tax" },
  ),
];
