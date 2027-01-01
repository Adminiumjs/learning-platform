/**
 * A course paid for in parts after the school had closed it: what the formulas and stamps of a membership and its
 * enrolment say as its parts are paid, given back, disputed and won. A purchase goes the same way, and is played whole
 * against a built Adminium (`contract/paid-again.contract.test.ts`); a part given back is not, as Adminium's test mode
 * writes no refund into the school's own records.
 */
import { evaluateFormula, formulaOrder, type FormulaExpr } from "@adminiumjs/manifest";
import { describe, expect, it } from "vitest";

import { TABLES } from "./tables.ts";

type Values = Record<string, unknown>;
interface Rules { formula?: FormulaExpr; stamp?: { set: unknown; on: { column: string; values: unknown[] } } }

/** The row after a change, as Adminium leaves it: the stamps of what changed, the formulas, and the stamps of those. */
function after(ref: string, before: Values, change: Values, now: string): Values {
  const columns = TABLES.find((t) => t.ref === ref)!.columns.map((c) => ({ ref: c.ref, rules: (c.rules ?? {}) as Rules }));
  const formulas = new Map(columns.filter((c) => c.rules.formula !== undefined).map((c) => [c.ref, c.rules.formula!]));
  const row: Values = { ...before, ...change };
  const stamps = (was: Values) => {
    for (const { ref: column, rules } of columns) {
      const on = rules.stamp?.on;
      if (on === undefined || on.values === undefined || !on.values.includes(row[on.column]) || on.values.includes(was[on.column])) continue;
      const set = rules.stamp!.set;
      row[column] = set === "now" ? now : typeof set === "object" && set !== null && "copy" in set ? row[String(set.copy)] : row[column];
    }
  };
  stamps(before);
  const held = { ...row };
  for (const column of formulaOrder(formulas)) {
    const said = evaluateFormula(formulas.get(column)!, row, 0);
    row[column] = said === null ? null : Number(said);
  }
  stamps(held);
  return row;
}

const at = (hour: number) => `2027-01-04T${String(hour).padStart(2, "0")}:00:00Z`;
/** What the enrolment counts of its one membership. */
const counted = (m: Values): Values => ({ bought_in_parts: m["parts_kept"], parts_paid_at: m["parts_kept"] === 1 ? m["parts_kept_at"] : null });
const says = (e: Values) => ({ opens: e["opens_alone"], stands: e["stands"] });

describe("a course paid for in parts after the school had closed it", () => {
  const ended = (shut: Values) => after("enrolments", after("enrolments", {}, { state: "active", way: "office", created_at: at(1) }, at(1)), shut, at(8));
  const paid = () => after("memberships", { agreed_at: at(9), parts_of: 3, parts_paid: 2, status: "active" }, { parts_paid: 3, status: "ended" }, at(10));

  it("is theirs with the last part, closed when one is given back, and theirs again when a dispute is won", () => {
    for (const shut of ["ended", "paused"]) {
      let member = paid();
      expect(member).toMatchObject({ parts_kept: 1, parts_kept_at: at(10) });
      let place = ended({ state: shut });
      expect(says(place)["opens"], shut).toBe(0);
      place = after("enrolments", place, counted(member), at(10));
      expect(place["bought_since_shut"], shut).toBe(1);
      expect(says(place)["opens"], shut).toBe(1);
      // What the rule does a moment later.
      place = after("enrolments", place, { state: "active" }, at(11));
      expect(says(place), shut).toEqual({ opens: 1, stands: 1 });

      member = after("memberships", member, { parts_paid: 2 }, at(12));
      expect(member["parts_kept"]).toBe(0);
      place = after("enrolments", place, counted(member), at(12));
      expect(says(place), shut).toEqual({ opens: 0, stands: 0 });

      member = after("memberships", member, { parts_paid: 3 }, at(13));
      expect(member, "no new purchase").toMatchObject({ parts_kept: 1, parts_kept_at: at(10) });
      expect(says(after("enrolments", place, counted(member), at(13))), shut).toEqual({ opens: 1, stands: 1 });
      // Ended by the school in between, it stays ended.
      const over = after("enrolments", after("enrolments", place, { state: "ended" }, at(12)), counted(member), at(13));
      expect([over["bought_since_shut"], says(over)], shut).toEqual([0, { opens: 0, stands: 0 }]);
    }
  });

  it("past its last day, it closes the same way", () => {
    let member = paid();
    let place = after("enrolments", ended({ ends_at: at(7) }), counted(member), at(10));
    expect(place).toMatchObject({ bought_since_end: 1, school_end: at(7) });
    place = after("enrolments", place, { ends_at: "2037-01-02T10:00:00Z" }, at(11));
    expect(says(place)).toEqual({ opens: 1, stands: 1 });
    member = after("memberships", member, { parts_paid: 2 }, at(12));
    place = after("enrolments", place, counted(member), at(12));
    expect(says(place)).toEqual({ opens: 0, stands: 0 });
    // A new last day from the school, and it is the school's place.
    expect(says(after("enrolments", place, { ends_at: "2027-06-30T00:00:00Z" }, at(13)))).toEqual({ opens: 1, stands: 1 });
  });
});
