/**
 * Every table the manifest asks Adminium to make, in the groups of plan 92 §7.
 * Each group is its own module under `tables/`.
 */
import { BELONGS } from "./belongs.ts";
import type { Table } from "./columns.ts";
import { STATES } from "./states.ts";
import { ACCESS_TABLES } from "./tables/access.ts";
import { FEE_TABLE_LIST } from "./tables/fees.ts";
import { MEMBERSHIP_TABLES } from "./tables/memberships.ts";
import { MONEY_TABLES } from "./tables/money.ts";
import { PEOPLE_TABLES } from "./tables/people.ts";
import { STRUCTURE_TABLES } from "./tables/structure.ts";
import { TEACHING_TABLES } from "./tables/teaching.ts";

export type { Column, Table } from "./columns.ts";

const ALL: Table[] = [...PEOPLE_TABLES, ...TEACHING_TABLES, ...STRUCTURE_TABLES, ...ACCESS_TABLES, ...MONEY_TABLES, ...MEMBERSHIP_TABLES, ...FEE_TABLE_LIST];

/** Every table, with its life (`states.ts`) and whose its rows are (`belongs.ts`) where it has them. */
export const TABLES: Table[] = ALL.map((t) => ({
  ...t,
  ...(STATES[t.ref] === undefined || t.states !== undefined ? {} : { states: STATES[t.ref] }),
  ...(BELONGS[t.ref] === undefined ? {} : { belongs: BELONGS[t.ref] }),
}));
