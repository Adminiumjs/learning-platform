/**
 * Every table the manifest asks Adminium to make, in the groups of plan 92 §7.
 * Each group is its own module under `tables/`.
 */
import type { Table } from "./columns.ts";
import { ACCESS_TABLES } from "./tables/access.ts";
import { MONEY_TABLES } from "./tables/money.ts";
import { PEOPLE_TABLES } from "./tables/people.ts";
import { STRUCTURE_TABLES } from "./tables/structure.ts";
import { TEACHING_TABLES } from "./tables/teaching.ts";

export type { Column, Table } from "./columns.ts";

export const TABLES: Table[] = [...PEOPLE_TABLES, ...TEACHING_TABLES, ...STRUCTURE_TABLES, ...ACCESS_TABLES, ...MONEY_TABLES];
