/**
 * What Adminium does on an enrolment after the write that called for it.
 *
 * A certificate comes by itself only from the learner's own progress. As a lesson is finished, in that very request,
 * Adminium asks whether that earned it (`enrolments.earns`), and notes a yes on the learner's own progress. Nothing the
 * school changes on the course later is read, were it a second later: a lesson taken away makes nobody finish, and nobody who finished long ago
 * is sent one because certificates were switched on.
 *
 * A course paid for again opens again, whatever had closed its enrolment, for as long as that payment holds
 * (`tables/access.ts`).
 */
import { l } from "./labels.ts";

/**
 * Heard as the lesson is finished, never on a new row: Adminium also looks for new rows once a minute, and by then the
 * answer may be what the school changed meanwhile. The page makes the row first and finishes the lesson after
 * (`publicLive.ts`); a lesson the school writes down as finished sends nothing by itself.
 */
const EARNED = {
  key: "lesson-finished",
  name: l("See whether a finished lesson earned the certificate"),
  enabled: true,
  trigger: {
    kind: "record",
    event: "updated",
    table: "progress",
    changedColumn: "done",
    // Asked here and not in the step: the step runs some seconds later, and may find what the school changed meanwhile.
    when: [
      { left: { field: "done" }, op: "is", right: 1 },
      { left: { count: { table: "enrolments", matchColumn: "id", equalsField: "enrolment_id", where: { left: { field: "earns" }, op: "is", right: 1 } } }, op: "gt", right: 0 },
    ],
  },
  graph: {
    version: 1,
    nodes: [
      { id: "t", kind: "trigger", title: "A learner finished a lesson" },
      { id: "read", kind: "action", title: "Note that it earned the certificate", action: { kind: "record.update", values: { earned: "1" } } },
    ],
  },
};

/**
 * Money is never taken for a course that stays shut: paid for, whole or every part, after the school had ended or paused
 * it, it is open at once (`bought_since_shut`), and here its enrolment runs again. Never for a payment from before.
 */
const AGAIN = {
  key: "bought-open-again",
  name: l("Run an ended or paused enrolment again once its course is paid for"),
  enabled: true,
  trigger: { kind: "record", event: "updated", table: "enrolments", changedColumn: "bought_since_shut", when: [{ left: { field: "bought_since_shut" }, op: "is", right: 1 }] },
  graph: {
    version: 1,
    nodes: [
      { id: "t", kind: "trigger", title: "Paid for after it was closed" },
      { id: "open", kind: "action", title: "Run it again", action: { kind: "record.update", values: { state: "active" } } },
    ],
  },
};

/** Paid for after its last day: that day is moved ten years on, as no day can be emptied here. The one it was stays in `school_end`. */
const PAST_ITS_END = {
  key: "bought-after-the-end",
  name: l("Open a course again that is paid for after its last day"),
  enabled: true,
  trigger: { kind: "record", event: "updated", table: "enrolments", changedColumn: "bought_since_end", when: [{ left: { field: "bought_since_end" }, op: "is", right: 1 }] },
  graph: {
    version: 1,
    nodes: [
      { id: "t", kind: "trigger", title: "Paid for after its last day" },
      { id: "on", kind: "action", title: "Move its last day", action: { kind: "record.update", values: { ends_at: { daysAfter: { now: true, days: 3650 } } } } },
    ],
  },
};

export const ENROLMENT_RULES = [EARNED, AGAIN, PAST_ITS_END];
