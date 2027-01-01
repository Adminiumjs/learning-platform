/**
 * `manifest.json`, assembled from the modules beside this file.
 *
 * The manifest is what Adminium installs: the tables and their rules, the
 * pages, the roles, the doors, the e-mails. It is written from typed modules
 * because it is long and mostly the same eight languages over and over. The
 * file is still the product's input, checked in; `manifest-drift.test.ts`
 * fails when it and the modules disagree (`npm run manifest` re-writes it).
 *
 * Plan 92 T13 builds it in slices on the engine's newest rc, with fixtures for
 * what the engine has not built yet (LA1–LA21): a word the engine does not know
 * stays out of this file until the rc that carries it.
 */
import { EARNINGS_SAMPLE_FILE, FORMS_SAMPLE_FILE, QUIZ_KEYS_FILE, SAMPLE_FILE, samplePeople } from "../data/sample.ts";
import { POINTS_BLOCK } from "../legal/points.ts";
import { ADD_ONS } from "./add-ons.ts";
import { untranslated } from "./labels.ts";
import { MEMBERSHIPS, PAYMENTS } from "./memberships.ts";
import { MODULES } from "./modules.ts";
import { NAV_GROUPS, pages } from "./pages.ts";
import { DOCUMENTS } from "./documents.ts";
import { PEOPLE } from "./people.ts";
import { ISSUES } from "./issues.ts";
import { emailTemplates } from "./emails.ts";
import { AUTOMATIONS, digestTemplate } from "./digest.ts";
import { ENROLMENT_RULES } from "./enrolment-rules.ts";
import { LESSON_AGAIN_RULE, LESSON_DAY_RULE } from "./progress.ts";
import { outbox } from "./mail.ts";
import { CHECK_ACCESS, PUBLIC_ACCESS, PUBLIC_READS } from "./public.ts";
import { RECORD_CLASSES } from "./record-classes.ts";
import { ROLES } from "./roles.ts";
import { INVITE_RULE } from "./sign-up.ts";
import { TABLES } from "./tables.ts";

/** This release. The reworked app began at 0.2.0 (D1, start clean: 0.1.0 was never released, so nothing migrates). */
export const VERSION = "0.2.8";

/**
 * The Adminium release that first reads everything below. Raised to the rc
 * that carries plan 92's core asks as they land (T07–T11); the validator pin
 * (`@adminiumjs/manifest`) moves with it.
 */
export const MIN_ADMINIUM = "0.4.34";

/**
 * The school's legal texts, kept by Adminium and written by the owner in Studio (P8 C): the band links only those
 * written (P8 B). The withdrawal information is needed only while the school sells to consumers in the EU; the
 * accessibility statement is the EU Accessibility Act's (LA14, Adminium 0.4.0-rc.16).
 */
const LEGAL = {
  kinds: ["legal_notice", "privacy", "terms", "withdrawal_info", "accessibility"],
  whenEu: ["withdrawal_info"],
  eu: { table: "settings", column: "eu_on" },
  identity: { table: "settings", name: "school_name", address: ["address"], email: "email", phone: "phone" },
};

const ENV = {
  VITE_ADMINIUM_API_BASE_URL: { required: false, example: "https://admin.example.com" },
  VITE_ADMINIUM_PUBLISHABLE_KEY: { required: false, example: "adm_pub_..." },
};

export function buildManifest(): Record<string, unknown> {
  return {
    kind: "app",
    manifestVersion: 1,
    key: "learning-platform",
    name: "Learning Platform",
    version: VERSION,
    publisher: { id: "adminium", name: "Adminium", url: "https://adminium.dev" },
    license: "MIT",
    description: {
      key: "mft.learning-platform.desc",
      fallback:
        "Courses, academies and schools on your own database: sell courses one by one or by membership, run programmes with live classes, or a school with years, classes, report cards and guardians.",
    },
    categories: ["commerce", "operations"],
    compatibility: {
      minAdminiumVersion: MIN_ADMINIUM,
      engines: ["sqlite", "postgres", "mysql"],
    },
    capabilities: ["email-delivery"],
    frontends: [
      { side: "staff", kind: "spa", entry: "index.html", env: ENV, placement: "internal", instances: true, routes: { today: "/today" } },
      { side: "customer", kind: "spa", entry: "index.html", env: ENV, instances: true, routes: { catalogue: "/" } },
    ],
    modules: MODULES,
    navGroups: NAV_GROUPS,
    addOns: ADD_ONS,
    requiredSchema: { prefixed: true, tables: TABLES },
    pages: pages(),
    roles: ROLES,
    people: PEOPLE,
    recordClasses: RECORD_CLASSES,
    publicAccess: [...PUBLIC_ACCESS, ...CHECK_ACCESS],
    publicReads: PUBLIC_READS,
    payments: PAYMENTS,
    memberships: MEMBERSHIPS,
    issues: ISSUES,
    documents: DOCUMENTS,
    legal: LEGAL,
    points: POINTS_BLOCK,
    outbox: outbox(),
    emailTemplates: [...emailTemplates(), digestTemplate()],
    // T7 (LA51): the office's morning summary, by the clock.
    automations: [...AUTOMATIONS, INVITE_RULE, LESSON_AGAIN_RULE, LESSON_DAY_RULE, ...ENROLMENT_RULES],
    // Tessera Languages, the school the comps draw (`src/data/sample.ts`); its staff are sample people.
    // Its members are recorded as Adminium's own test memberships, so O10's actions work on them (LA28).
    // Earnings' rows for the sample (LA58): its payees and rules, so the sample's payments post through them.
    sampleData: { file: SAMPLE_FILE, people: samplePeople(), memberships: true, addOns: { earnings: { file: EARNINGS_SAMPLE_FILE }, forms: { file: FORMS_SAMPLE_FILE, quizKeys: QUIZ_KEYS_FILE } } },
  };
}

/** The manifest as it is written to disk: two-space JSON and a final newline. */
export function manifestText(): string {
  const text = `${JSON.stringify(buildManifest(), null, 2)}\n`;
  const missing = untranslated();
  if (missing.length > 0) {
    throw new Error(
      `these labels have no translation in translations/manifest, so the manifest would show English in seven languages:\n  ${missing.join("\n  ")}`,
    );
  }
  return text;
}
