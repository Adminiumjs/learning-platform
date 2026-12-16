/**
 * The Learning Platform section in the dashboard: its pages and their forms.
 *
 * Staff menus group by job (plan 92 §6): Teach, Content, Office, Money,
 * Reports, Settings. T13 slice 1 has the People page only; the rest come with
 * their tables (slice 7). Forms are v2 documents with no section headings (a
 * heading is one untranslated string; every field carries its column's label
 * in all eight languages).
 */
import { l, titles } from "./labels.ts";

export const NAV_GROUPS = [
  { key: "teach", label: l("Teach"), order: 1 },
  { key: "content", label: l("Content"), order: 2 },
  { key: "office", label: l("Office"), order: 3 },
  { key: "money", label: l("Money"), order: 4 },
  { key: "reports", label: l("Reports"), order: 5 },
  { key: "setup", label: l("Settings"), order: 6 },
];

type Field = Record<string, unknown>;
const f = (column: string, more: Field = {}): Field => ({ column, ...more });
const title = (column: string): Field => ({ column, control: "title", span: 2 });
const wide = (column: string, control = "textarea"): Field => ({ column, control, span: 2 });
const toggle = (column: string): Field => ({ column, control: "toggle-row" });
const form = (...sections: Field[][]) => ({
  form: { v: 2, sections: sections.map((fields, i) => ({ id: `s${String(i + 1)}`, fields })) },
});

interface PageSpec {
  ref: string;
  template: string;
  title: string;
  group: string;
  icon: string;
  order: number;
  table?: string;
  module?: string;
  config: Record<string, unknown>;
}

const SPECS: PageSpec[] = [
  {
    ref: "lp-people",
    template: "page-master-detail",
    title: "People",
    group: "office",
    icon: "users-round",
    order: 1,
    table: "people",
    config: form(
      [title("name"), f("email", { control: "email" }), f("language"), f("state", { control: "select" })],
      [toggle("age_confirmed"), f("birth_date", { control: "date" }), toggle("minor"), f("certificate_name", { control: "segmented" })],
      [wide("note")],
    ),
  },
];

export function pages(): unknown[] {
  return SPECS.map((spec) => ({
    ref: spec.ref,
    template: spec.template,
    title: { key: `mft.${spec.ref.replaceAll("-", ".")}`, fallback: spec.title },
    titles: titles(spec.title),
    nav: { group: spec.group, icon: spec.icon, order: spec.order },
    ...(spec.module === undefined ? {} : { module: spec.module }),
    ...(spec.table === undefined ? {} : { bindings: { rows: spec.table } }),
    config: spec.config,
  }));
}

/** Every page's ref, in order (the roles grant them by name). */
export const PAGE_REFS = SPECS.map((spec) => spec.ref);
