/**
 * The add-ons this app works with (plan 92 §4.1, §4.8). Nothing is required:
 * a creator who sells recorded courses needs none of them. Each is a feature
 * need, offered at install, and its part of the app switches off without it.
 *
 *   Forms & surveys   quiz questions (LA4, CR-FORMS-1), application forms and
 *                     course reviews (plan 91's moderated reviews).
 *   Invoices          fees and company-seat invoices, credit notes on a refund
 *                     (CR-INV-1); linked in a later slice, on its `invoice@1`
 *                     shape.
 *   Earnings          the ledger for instructors and affiliates (Q23 A):
 *                     released in 1.0.49; its postings, payee link and O6's
 *                     live reads are a slice of their own, so it is not
 *                     offered yet and O6 waits behind `staff/earnings.ts`.
 *   Offers, Pages     suggested: codes and gift cards; the school's site.
 *
 * Ranges are the add-ons' release beside Adminium 0.4.0 (1.0.49, 2026-12-19);
 * each is raised to the release that carries its change request (T12).
 */
import { l } from "./labels.ts";

export const FORMS_RANGE = "^1.0.49";
export const INVOICES_RANGE = "^1.0.49";
export const OFFERS_RANGE = "^1.0.49";

export const QUIZZES = "quizzes";
export const APPLICATIONS = "applications";

export const ADD_ONS = {
  suggests: [
    { key: "forms", range: FORMS_RANGE, checked: true, reason: l("Quizzes, application forms and course reviews") },
    { key: "invoices", range: INVOICES_RANGE, checked: false, reason: l("Fees, company-seat invoices and credit notes") },
    { key: "offers", range: OFFERS_RANGE, checked: false, reason: l("Discount codes and gift cards") },
  ],
  features: [
    { id: QUIZZES, label: l("Quizzes"), requires: ["forms"] },
    { id: APPLICATIONS, label: l("Applications"), requires: ["forms"] },
  ],
};
