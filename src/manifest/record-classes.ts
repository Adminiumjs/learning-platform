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
 *
 * A row's own lines are in a class too, or they would keep the row for good (Adminium 0.4.14): a conversation's
 * messages, a report's decision, a report card's lines, the peer reviews of a piece of work. Lines with no day of their
 * own go by their row's, one class before it.
 */
import { l } from "./labels.ts";

/** `tables`: each table and the column linking its row to a person. `from`: a date, or a link and a date of its row. */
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
  keep: { n: keep.n, unit: keep.unit, from: keep.from.split(".") },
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
  // Somebody's own account whose code or link was never used: nobody's, so it goes after a week, and what was typed with it.
  cls("never-opened", "Accounts nobody opened", { people: "id" }, { n: 7, unit: "days", from: "waiting_since" }),
  nobodys("sign-ups", "Accounts asked for", ["sign_ups"], { n: 7, unit: "days", from: "created_at" }),
  cls(
    "student-work",
    "Students' work and marks",
    { attempts: "person_id", submissions: "person_id", grades: "person_id", peer_reviews: "reviewer_id" },
    { n: 3, unit: "years", from: "created_at" },
  ),
  cls("peer-tasks", "Peer reviews to do", { peer_assignments: "reviewer_id" }, { n: 3, unit: "years", from: "submission_id.created_at" }),
  cls("attendance-notes", "Absence notes", { absence_notes: "person_id" }, { n: 2, unit: "years", from: "created_at" }),
  cls("lesson-notes", "Lesson notes", { notes: "person_id" }, { n: 2, unit: "years", from: "created_at" }),
  cls("course-talk", "Questions and posts", { posts: "person_id", reports: "reporter_id", report_decisions: "reporter_id" }, { n: 2, unit: "years", from: "created_at" }),
  cls("messages", "Messages with the school", { conversations: "person_id", conversation_messages: "person_id" }, { n: 2, unit: "years", from: "created_at" }),
  cls("report-cards", "Report cards", { report_cards: "person_id" }, { n: 10, unit: "years", from: "created_at" }),
  cls("report-card-lines", "Report card lines", { report_card_lines: "person_id" }, { n: 10, unit: "years", from: "report_card_id.created_at" }),
  nobodys("recordings", "Class recordings", ["recordings"], { n: 1, unit: "days", from: "remove_on" }),
  cls("mail", "E-mails sent", { outbox: "person_id", invitations: "person_id" }, { n: 1, unit: "years", from: "created_at" }),
  cls(
    "money",
    "Purchases, payments and withdrawals",
    { purchases: "buyer_id", withdrawals: "person_id" },
    { n: 10, unit: "years", from: "created_at" },
    { law: "tax" },
  ),
  // Sent without signing in, so tied to no person: kept as long as the purchases they are about.
  nobodys("withdrawal-notices", "Withdrawals sent by form", ["withdrawal_notices"], { n: 10, unit: "years", from: "received_at" }),
];
