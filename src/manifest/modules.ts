/**
 * The parts of the app the school switches on and off (D2): the kinds of
 * school it runs. A part that is off hides its menus, pages and public
 * entries; its tables and rows stay. Picked at first run (O11).
 */
import { l } from "./labels.ts";

export const MODULES = [
  { id: "creator", label: l("Courses sold one by one"), default: "on" },
  { id: "academy", label: l("Programmes with teachers"), default: "off" },
  { id: "school", label: l("Years, classes and an office"), default: "off" },
  // The school's invoices and credit notes (O5), on the Invoices add-on's shape: there while Invoices is.
  { id: "fees", label: l("Fees and invoices"), default: "on", feature: "fees" },
];
