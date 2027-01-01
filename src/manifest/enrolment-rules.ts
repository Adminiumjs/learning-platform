/**
 * What Adminium does on an enrolment after the write that called for it.
 *
 * A certificate comes by itself only from the learner's own progress. As a lesson is finished, in that very request,
 * Adminium asks whether that earned it (`enrolments.earns`), and notes a yes on the learner's own progress. Nothing the
 * school changes on the course later is read, were it a second later: a lesson taken away makes nobody finish, and nobody who finished long ago
 * is sent one because certificates were switched on.
 *
 * A course paid for again opens again, whatever had closed its enrolment.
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

/** Paid for again in parts, every part: an enrolment the school had ended is the member's again. A purchase does so by itself (`states.ts`). */
const AGAIN_IN_PARTS = {
  key: "parts-open-again",
  name: l("Open an ended enrolment again once its course is paid for in parts"),
  enabled: true,
  trigger: { kind: "record", event: "updated", table: "enrolments", changedColumn: "is_bought", when: [{ left: { field: "is_bought" }, op: "is", right: 1 }, { left: { field: "state" }, op: "is", right: "ended" }, { left: { field: "bought_in_parts" }, op: "gt", right: 0 }] },
  graph: {
    version: 1,
    nodes: [
      { id: "t", kind: "trigger", title: "Every part is paid" },
      { id: "open", kind: "action", title: "Open it again", action: { kind: "record.update", values: { state: "active" } } },
    ],
  },
};

/** Paid for after its last day: that day is moved ten years on, as no day can be emptied here. */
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

export const ENROLMENT_RULES = [EARNED, AGAIN_IN_PARTS, PAST_ITS_END];
