/**
 * A lesson changed after a student began it: its film's length was set at last, or a check was added. How it is finished
 * is taken onto their progress when that row is made, and no total may follow a linked row, so the lesson's page asks
 * for it again (`facts_asked_at`) when the two differ. What is written is Adminium's own reading of the lesson.
 */
import { l } from "./labels.ts";

export const LESSON_AGAIN_RULE = {
  key: "lesson-read-again",
  name: l("Take a changed lesson’s length and check onto the progress of who began it"),
  enabled: true,
  trigger: { kind: "record", event: "updated", table: "progress", changedColumn: "facts_asked_at", when: [{ left: { field: "done" }, op: "is", right: 0 }] },
  graph: {
    version: 1,
    nodes: [
      { id: "t", kind: "trigger", title: "The lesson’s page found it changed" },
      { id: "again", kind: "action", title: "Read the lesson again", action: { kind: "record.update", values: { finish_now: "{{lesson_id.finish}}", minutes_now: "{{lesson_id.watch_minutes}}" } } },
    ],
  },
};

/** A lesson ticked before its day was kept: asked by the same page, it is given one, and the lesson after it opens. */
export const LESSON_DAY_RULE = {
  key: "lesson-finished-before",
  name: l("Give a lesson finished in an earlier version its day"),
  enabled: true,
  trigger: {
    kind: "record",
    event: "updated",
    table: "progress",
    changedColumn: "facts_asked_at",
    when: [{ left: { field: "done" }, op: "is", right: 1 }, { left: { field: "completed_at" }, op: "is_empty" }],
  },
  graph: {
    version: 1,
    nodes: [
      { id: "t", kind: "trigger", title: "The lesson’s page found it has no day" },
      { id: "day", kind: "action", title: "Keep the day", action: { kind: "record.update", values: { done_before: "true" } } },
    ],
  },
};
