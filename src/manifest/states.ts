/**
 * The life of every row that has one (`table.states`), kept by Adminium for
 * every writer: a move not listed here is refused, whoever sends it.
 *
 * Kept in one place so the moves of the whole school read together. The
 * money moves (paid, refunded, withdrawn, disputed) are the payments engine's
 * and the withdrawal flow's; a role-only move names its roles in slice 7.
 */
import { l } from "./labels.ts";

const states = (column: string, initial: string, moves: Record<string, string[]>, more: Record<string, unknown> = {}) => ({ column, initial, moves, ...more });

export const STATES: Record<string, Record<string, unknown>> = {
  // An open-teaching instructor's edit after approval goes back to review (D50); a sold course retires with notice (D56).
  courses: states("state", "draft", {
    draft: ["review", "published"],
    review: ["draft", "published"],
    published: ["review", "retiring"],
    retiring: ["published", "retired"],
    retired: [],
  }),
  offers: states("state", "draft", { draft: ["on_sale"], on_sale: ["paused", "ended"], paused: ["on_sale", "ended"], ended: [] }),
  programmes: states("state", "draft", { draft: ["open", "running"], open: ["running", "ended"], running: ["ended"], ended: [] }),
  classes: states("state", "planned", { planned: ["running", "ended"], running: ["ended"], ended: [] }),
  // "Show the code" (E-live, LA20): a new code each time, typed by students for the next minutes.
  sessions: states(
    "state",
    "planned",
    { planned: ["live", "done", "cancelled"], live: ["done"], done: [], cancelled: ["planned"] },
    { actions: [{ id: "show-code", label: l("Show the code"), set: { code_opened_at: { now: true } }, in: ["planned", "live"] }] },
  ),
  // A paused enrolment (a failed part, an overdue fee the school chose to pause on, D36, D38) opens again; an ended one does when its course is paid for again (below), or the school says so.
  // The office invites, blocks and lets in again in any order. Somebody's own first visit says the account is theirs: it
  // no longer waits, and is not removed (`record-classes.ts`); so does the office's own invitation.
  people: states(
    "state",
    "active",
    { active: ["invited", "blocked"], invited: ["active", "blocked"], blocked: ["active", "invited"] },
    { starts: ["invited", "blocked"], children: { first_visits: { via: "person_id", clearOnCreate: ["waiting_since"] }, invitations: { via: "person_id", clearOnCreate: ["waiting_since"] } } },
  ),
  enrolments: states("state", "active", { active: ["paused", "ended"], paused: ["active", "ended"], ended: ["active"] }),
  purchases: states(
    "state",
    "waiting",
    {
      waiting: ["paid", "part_paid"],
      part_paid: ["paid", "refunded", "withdrawn", "disputed"],
      paid: ["refunded", "withdrawn", "disputed"],
      disputed: ["paid", "refunded"],
      refunded: [],
      withdrawn: [],
    },
    {
      noDelete: { when: ["paid", "part_paid", "refunded", "withdrawn", "disputed"] },
      // On the school's pages nobody buys who hasn't said they are old enough (`may_sell`).
      create: { requires: { where: [{ column: "may_sell", eq: 1 }] } },
      // Money is never taken for a course that stays shut: paid, an enrolment the school had ended or paused is open again.
      effects: [{ on: { to: "paid" }, via: "course_enrolment_id", set: { state: "active" } }],
    },
  ),
  withdrawals: states("state", "received", { received: ["refunded", "refused"], refunded: [], refused: [] }),
  attempts: states("state", "open", { open: ["handed_in", "void"], handed_in: ["scored", "graded", "void"], scored: ["graded", "void"], graded: ["void"], void: [] }),
  submissions: states("state", "draft", { draft: ["handed_in"], handed_in: ["returned", "graded"], returned: ["handed_in", "graded"], graded: ["returned"] }),
  extensions: states("state", "asked", { asked: ["granted", "refused"], granted: [], refused: [] }),
  applications: states("state", "sent", { sent: ["accepted", "refused", "withdrawn"], accepted: [], refused: [], withdrawn: [] }),
  seats: states("state", "waiting", { waiting: ["open", "ended"], open: ["ended"], ended: [] }),
  waiting_list: states("state", "waiting", { waiting: ["offered", "left"], offered: ["taken", "waiting", "left"], taken: [], left: [] }),
  // Nothing is charged before an approval (D39); an expired one is asked again as a new row.
  approvals: states("state", "waiting", { waiting: ["approved", "refused", "expired"], approved: [], refused: [], expired: [] }),
  reports: states("state", "open", { open: ["decided"], decided: [] }),
  // A published report card is locked; a correction is a new card.
  report_cards: states("state", "draft", { draft: ["published"], published: [] }, { lock: { when: ["published"], except: [] } }),
  referrals: states("state", "clicked", { clicked: ["bought", "refused"], bought: ["refused"], refused: [] }),
  affiliates: states("state", "applied", { applied: ["active", "ended"], active: ["paused", "ended"], paused: ["active", "ended"], ended: [] }),
  conversations: states("state", "open", { open: ["closed"], closed: ["open"] }),
};
