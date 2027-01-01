/** What the school keeps: a row's own lines go with it, or they would keep it for good (Adminium 0.4.14). */
import { describe, expect, it } from "vitest";

import { RECORD_CLASSES } from "./record-classes.ts";
import { TABLES } from "./tables.ts";

interface Column {
  ref: string;
  nullable?: boolean;
  references?: string;
  rules?: { copy?: { via: string; from: string } };
}
const tables = TABLES as unknown as { ref: string; columns: Column[] }[];
const classes = RECORD_CLASSES as unknown as { key: string; tables: string[]; person?: Record<string, string>; keep: { from: string[] } }[];

describe("record classes", () => {
  it("leave no line behind that must name a row they delete", () => {
    // Somebody who never opened their account has no row of their own; once they have any, they are kept.
    const inOne = new Set(classes.filter((c) => c.key !== "never-opened").flatMap((c) => c.tables));
    const stuck = tables.flatMap((t) => t.columns.filter((c) => c.references !== undefined && inOne.has(c.references) && c.nullable !== true && !inOne.has(t.ref)).map((c) => `${t.ref}.${c.ref}`));
    expect(stuck).toEqual([]);
  });
  it("know whose each row is, so a hold on somebody keeps their lines too", () => {
    const person = (table: string) => {
      const link = classes.find((c) => c.tables.includes(table))!.person![table]!;
      return tables.find((t) => t.ref === table)!.columns.find((c) => c.ref === link)!;
    };
    for (const [line, via] of [["conversation_messages", "conversation_id"], ["report_decisions", "report_id"], ["report_card_lines", "report_card_id"], ["peer_reviews", "peer_assignment_id"]] as const) {
      expect(person(line), line).toMatchObject({ references: "people", nullable: true, rules: { copy: { via } } });
    }
    expect(person("peer_assignments").references).toBe("people");
  });
  it("remove an account nobody opened after a week, and never one somebody opened", () => {
    const never = classes.find((c) => c.key === "never-opened")!;
    expect([never.tables, never.keep]).toEqual([["people"], { n: 7, unit: "days", from: ["waiting_since"] }]);
    const people = tables.find((t) => t.ref === "people") as unknown as { states: { children: Record<string, unknown> } };
    expect(people.states.children["first_visits"]).toEqual({ via: "person_id", clearOnCreate: ["waiting_since"] });
  });
  it("count a line with no day of its own from its row's", () => {
    expect(classes.find((c) => c.key === "report-card-lines")!.keep.from).toEqual(["report_card_id", "created_at"]);
    expect(classes.find((c) => c.key === "peer-tasks")!.keep.from).toEqual(["submission_id", "created_at"]);
  });
});
