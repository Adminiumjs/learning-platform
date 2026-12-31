/**
 * The add-ons this app works with (plan 92 §4.1, §4.8). Nothing is required:
 * a creator who sells recorded courses needs none of them. Each is a feature
 * need, offered at install, and its part of the app switches off without it.
 *
 *   Forms & surveys   quiz questions (LA4, CR-FORMS-1), application forms and
 *                     course reviews (plan 91's moderated reviews).
 *   Invoices          fees and company-seat invoices, credit notes on a refund
 *                     (CR-INV-1, CR-INV-2): the Fees part's tables are built
 *                     on its `invoice@4` shape (`tables/fees.ts`).
 *   Earnings          the ledger for instructors and affiliates (Q23 A, D48):
 *                     each payment posts its sale, each money event its
 *                     refund or dispute; staff and affiliates link to their
 *                     payee; the share rules are its own (`rules`).
 *   Offers, Pages     suggested: codes and gift cards; the school's site.
 *
 * Ranges are the add-ons' release beside Adminium 0.4.0 (1.0.49, 2026-12-19);
 * each is raised to the release that carries its change request (T12):
 * Earnings to 1.0.50, whose `lines` an affiliate reads (LA54, Adminium 0.4.1), then 1.0.51, whose actions let the
 * app's sample post (LA58, Adminium 0.4.2); then all to 1.0.52, the release beside Adminium 0.4.3, whose Forms lets an
 * app's role read a form's questions and published copy (LA34, the course export); then 1.0.53, whose Forms lets it
 * write the builder's columns (a teacher publishes their own quiz, LA67). Invoices to 1.0.70, whose `invoice@4` holds
 * the buyer's address, the VAT for each rate and a credit note's own paper (Adminium 0.4.33).
 */
import { l } from "./labels.ts";

export const FORMS_RANGE = "^1.0.53";
export const INVOICES_RANGE = "^1.0.70";
export const OFFERS_RANGE = "^1.0.53";
export const EARNINGS_RANGE = "^1.0.53";

export const QUIZZES = "quizzes";
export const FEES = "fees";
export const APPLICATIONS = "applications";
/** The postings into the Earnings ledger: live only while Earnings is here. */
export const EARNINGS = "earnings";

export const ADD_ONS = {
  suggests: [
    { key: "forms", range: FORMS_RANGE, checked: true, reason: l("Quizzes, application forms and course reviews") },
    { key: "invoices", range: INVOICES_RANGE, checked: false, reason: l("Fees, company-seat invoices and credit notes") },
    { key: "offers", range: OFFERS_RANGE, checked: false, reason: l("Discount codes and gift cards") },
    { key: "earnings", range: EARNINGS_RANGE, checked: false, reason: l("Instructors' and affiliates' shares, statements and payouts") },
  ],
  features: [
    { id: QUIZZES, label: l("Quizzes"), requires: ["forms"] },
    { id: APPLICATIONS, label: l("Applications"), requires: ["forms"] },
    { id: EARNINGS, label: l("Shares and payouts"), requires: ["earnings"] },
    { id: FEES, label: l("Fees and invoices"), requires: ["invoices"] },
  ],
};
