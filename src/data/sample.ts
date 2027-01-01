/**
 * The sample school an operator adds from Adminium — `seeds/learning-platform.sample.json`, in the `adminium.sample/1`
 * format the manifest's `sampleData` names.
 *
 * It is Tessera Languages, the school the comps draw (plan 92 P0): the same nine staff, the same students, courses,
 * classes, work and money, read from `school-data.js` so no figure is typed twice. `buildSample()` is PURE and
 * deterministic: the committed bundle is compared with a fresh build byte for byte (`sample-drift.test.ts`), and
 * `db/seed.sql` is resolved from it (`sample-sql.ts`).
 *
 * ── TIME ───────────────────────────────────────────────────────────────────
 * The comps are drawn on Tuesday 13 October 2026 at 09:20 in Lisbon, week 5 of Term 1. Every date is written as days
 * from that Tuesday counted from the bundle's week anchor (`"@week": true`, `weekAnchor: "tue"`), so a sample added on
 * any day keeps each date's weekday: the Tuesday and Thursday evening classes stay on Tuesdays and Thursdays, and the
 * school's week is the one the comps show. A date the comps give an hour to is a wall time on the school's clock.
 * Birth dates are the one exception: years back, so written as dates.
 *
 * ── WHAT IS LEFT OUT ───────────────────────────────────────────────────────
 *   - Memberships and their periods: Adminium keeps a membership in its own record and mirrors it into the app's
 *     tables, so a sample row there would be a mirror of nothing. The plans and the courses they open are in; the five
 *     members, Aylin's credits (`course_unlocks` link a membership) and the membership payments wait for a way to add
 *     sample memberships to Adminium's record (the same gap as Bookings').
 *   - The Invoices and Earnings add-ons' rows (Teen B1 fees, Harbourline's invoice, the credit note, the ledger, the
 *     statements): an app ships them as a second file per add-on (`sampleData.addOns`) once the add-ons exist here.
 *   - Quiz questions and keys: Forms keeps the questions; the keys are in no sample at all (LA4).
 *   - The outbox: a queued sample message would go out.
 *   - Files (a recording's upload, covers): no assets yet.
 *
 * Every address is on `example.com`, which Adminium never sends to. Texts are English only until T17 brings the
 * other seven languages (`@t`).
 */
import { billingRow, type Billing } from "../lib/billing.ts";
import { onInvoice } from "../staff/fees.ts";
import * as D from "./school-data.js";

export const SAMPLE_FORMAT = "adminium.sample/1";
export const SAMPLE_FILE = "seeds/learning-platform.sample.json";
/** Ella's link code, the sample's own: the affiliate row and her payee in Earnings name each other by it. */
export const ELLA_CODE = "AF-EFSCHR2026";
/** The sample's rows for the Earnings add-on (LA58): its payees and their share rules, added with the sample. */
export const EARNINGS_SAMPLE_FILE = "seeds/learning-platform.earnings.sample.json";
/** The sample's rows for Forms (a quiz, S13) and the quiz's key, in a file of its own as Adminium keeps keys apart. */
export const FORMS_SAMPLE_FILE = "seeds/learning-platform.forms.sample.json";
export const QUIZ_KEYS_FILE = "seeds/learning-platform.quiz-keys.json";

type Value = string | number | boolean | null | Record<string, unknown> | unknown[];
export type SampleRow = Record<string, Value>;
export interface SampleTable {
  ref: string;
  /** In the rows for an add-on: a table of the app's own that links into it (`rules.addOnLink`). */
  own?: true;
  rows: SampleRow[];
}
export interface SampleBundle {
  format: typeof SAMPLE_FORMAT;
  app: "learning-platform";
  weekAnchor: "tue";
  assets: Record<string, { file: string; sha256: string }>;
  tables: SampleTable[];
}

/** The moment the comps are drawn at: Tuesday 13 October 2026, 09:20 in Lisbon (08:20 UTC, summer time). */
export const SAMPLE_MOMENT = Date.UTC(2026, 9, 13, 8, 20);
export const SAMPLE_ZONE = "Europe/Lisbon";
const TODAY: string = D.CLOCK.date;

// ── directives ──────────────────────────────────────────────────────────────

/** A date on the school's calendar, as days from the comps' Tuesday that keep their weekday. */
const day = (date: string) => ({ "@day": D.daysBetween(TODAY, date) as number, "@week": true });
/** A wall time on the school's clock. */
const wall = (date: string, time: string) => ({ ...day(date), "@time": time });
const at = (moment: { date: string; time: string }) => wall(moment.date, moment.time);
/** "19:00" moved by minutes, on the same day ("18:58", "19:09"). */
const addMinutes = (hhmm: string, minutes: number) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const t = Math.min(Math.max(h * 60 + m + minutes, 0), 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
const ref = (label: string) => ({ "@ref": label });
/** A year level's label: its name, as a label may spell it ("Teen B1" → "year:teen-b1"). */
const yearLabel = (name: string) => `year:${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
const who = (staffId: string) => ({ "@person": staffId });
const euros = (cents: number) => Math.round(cents) / 100;

// ── people ──────────────────────────────────────────────────────────────────

const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** A person's key: the comps' id for the named people, their name for the rest. */
const keyOf = (name: string): string => {
  const known = (D.PEOPLE as { id: string; name: string }[]).find((p) => p.name === name);
  return known?.id ?? fold(name).replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
};
const personRef = (idOrName: string) => ref(`person:${D.person(idOrName) === undefined ? keyOf(idOrName) : idOrName}`);
const emailOf = (name: string) => `${fold(name).replace(/[^a-z ]/g, "").trim().split(/\s+/).join(".")}@example.com`;

/** Students under 18 (D16): a birth date that makes them the comps' age on the comps' Tuesday. */
const BIRTH: Record<string, string> = { leo: "2010-03-14", maya: "2009-05-02", clara: "2009-11-20" };

/** Every person the comps name: the people, then each roster's students, once each. */
function everyone(): { key: string; name: string }[] {
  const out = new Map<string, string>();
  for (const p of D.PEOPLE as { id: string; name: string }[]) out.set(p.id, p.name);
  for (const roster of Object.values(D.ROSTERS) as string[][]) for (const name of roster) if (!out.has(keyOf(name))) out.set(keyOf(name), name);
  return [...out].map(([key, name]) => ({ key, name }));
}

/** Whom Harbourline's invoices are made out to: the company Nuno buys for. */
function nunoBilling(): Billing {
  const nuno = D.person("nuno") as { company: string; vat: string };
  return { business: true, company: nuno.company, street: "Rúa do Exemplo 12", postcode: "36201", city: "Vigo", country: "ES", taxId: nuno.vat.replace(/[^A-Z0-9]/g, ""), reference: "" };
}

// ── staff ───────────────────────────────────────────────────────────────────

/** The app's role each of the comps' staff holds (Inês is the owner too: Adminium's admin). */
const STAFF_KIND: Record<string, string> = { ines: "head", rui: "office", beatriz: "finance", daniel: "teacher", sofia: "teacher", marta: "teacher", tomas: "teacher", leonor: "assistant", kofi: "instructor" };

/** The sample people `sampleData.people` makes: staff who cannot sign in, each with the app's role. */
export function samplePeople(): { key: string; name: string; email: string; role: string }[] {
  return (D.STAFF as { id: string; name: string }[]).map((s) => ({ key: s.id, name: s.name, email: emailOf(s.name), role: STAFF_KIND[s.id]! }));
}

// ── courses ─────────────────────────────────────────────────────────────────

const KIND: Record<string, string> = { recorded: "recorded", open: "recorded", "live online": "live_online", "in person": "in_person" };
interface Course {
  id: string;
  title: string;
  kind: string;
  price?: number;
  parts?: { n: number; each: number };
  teacher?: string;
  teachers?: string[];
  assistant?: string;
  lessons?: number;
  modules?: number;
  level: string;
  lang: string;
  icon: string;
  credit?: boolean;
  open?: boolean;
  free?: boolean;
  openTeaching?: boolean;
  places?: number;
  waiting?: string[];
  recorded?: boolean;
  days?: string[];
  from?: string;
  to?: string;
  room?: string;
  programme?: string;
  year?: string;
}
const COURSES = D.COURSES as Course[];
/** The words the course pages draw (P1 S2, S2b, S2c): a subtitle, and the description's sections. */
const COURSE_TEXT: Record<string, { subtitle: string; description?: string }> = {
  c2: {
    subtitle: "Write e-mails at work that are short, polite and clear. 12 lessons, about 4 hours in all.",
    description: [
      "## What you'll learn",
      "- Subject lines that get read",
      "- Asking for things politely",
      "- Saying no, and complaining, without offence",
      "",
      "## What this offer contains",
      "Recorded video lessons with captions and transcripts, downloadable exercises, a quiz per module, a certificate of completion. No live classes, no marked work.",
    ].join("\n"),
  },
  c3: { subtitle: "Run and join meetings in English: agendas, interrupting politely, summing up. 10 lessons." },
  c5: { subtitle: "Six short lessons for ordering in a café. Open to everyone." },
};
/** The programme pages' words (P1 S3). */
const PROGRAMME_TEXT: Record<string, string> = {
  b1: "Three terms, two evenings a week on the school's meeting tool, with Daniel Okafor and Sofia Brandão.",
  teen: "For students aged 16 and 17, in Lisbon, after school. Three years: Teen A2, Teen B1, Teen B2. Report cards each term; guardians follow along.",
};
const teachersOf = (c: Course) => c.teachers ?? (c.teacher === undefined ? [] : [c.teacher]);

/** The comps' named lessons in B1 Evenings (`POSTS` ask about them); the rest are numbered. */
const UNIT_TITLES: Record<number, string> = { 3: "Opinions", 4: "Polite requests and complaints", 5: "Meetings" };
const NAMED_LESSONS: Record<string, [number, string][]> = {
  c7: [
    [3, "Opinions"],
    // P1 S8's unit outline: done, now, then Complaints.
    [4, "Polite requests"],
    [4, "Making polite requests"],
    [4, "Complaints"],
  ],
  // P1 S7: Aylin resumes at lesson 4.
  c2: [[2, "Saying no politely"]],
};
/** The text of a lesson the comps open (P1 S8's Overview). */
const LESSON_BODY: Record<string, string> = {
  "Making polite requests":
    "Ask a colleague for something without sounding rude.\n\n## Three ways to ask\n\n- Could you send me the figures by Friday?\n- Would you mind checking the room booking?\n- I was wondering if you could join the call.\n\nThe longer the request, the softer it sounds. Keep the short ones for small things.",
};
/** The briefs of the work the comps open (P1 S11). */
const BRIEFS: Record<string, string> = {
  "A complaint e-mail": "Write 120–150 words to a delivery company. Say what went wrong, how it affected you, and what you want them to do. Use two phrases from Unit 4.",
};
/** Lessons that open at a set moment (P1 S7b, S8: Unit 5 opens with session 10). */
const OPENS: Record<string, { module: number; at: { date: string; time: string } }> = {
  c7: { module: 5, at: { date: "2026-10-15", time: "19:00" } },
};

/** Modules the comps name, and how many lessons each holds (P1 S2's outline of Business English Emails). */
const NAMED_MODULES: Record<string, [string, number][]> = {
  c2: [
    ["Writing clear subject lines", 3],
    ["Requests and replies", 4],
    ["Complaints and apologies", 5],
  ],
};

/** A course's modules and lessons: its lessons spread over its modules in order, the first one a preview. */
function outline(c: Course): { modules: SampleRow[]; lessons: SampleRow[] } {
  const modules: SampleRow[] = [];
  const lessons: SampleRow[] = [];
  const count = c.modules ?? 0;
  const total = c.lessons ?? 0;
  if (count === 0 || total === 0) return { modules, lessons };
  const unit = c.id === "c7" ? "Unit" : "Module";
  for (let m = 1; m <= count; m++) {
    const named = NAMED_MODULES[c.id]?.[m - 1]?.[0];
    const title = named ?? (UNIT_TITLES[m] !== undefined && c.id === "c7" ? `${unit} ${String(m)} · ${UNIT_TITLES[m]}` : `${unit} ${String(m)}`);
    modules.push({ "@label": `module:${c.id}:${String(m)}`, course_id: ref(`course:${c.id}`), title, position: m });
  }
  // A named split puts its own count of lessons in each module; otherwise they are spread evenly.
  const split = NAMED_MODULES[c.id]?.flatMap(([, n], i) => Array.from({ length: n }, () => i + 1));
  const named = [...(NAMED_LESSONS[c.id] ?? [])];
  for (let n = 1; n <= total; n++) {
    const m = split?.[n - 1] ?? Math.min(count, Math.floor(((n - 1) * count) / total) + 1);
    const index = named.findIndex(([mod]) => mod === m);
    const title = index >= 0 ? named.splice(index, 1)[0]![1] : `Lesson ${String(n)}`;
    lessons.push({
      "@label": `lesson:${c.id}:${String(n)}`,
      course_id: ref(`course:${c.id}`),
      module_id: ref(`module:${c.id}:${String(m)}`),
      title,
      position: n,
      // The sample holds no films: a lesson is read, or was held live, and ticked when done.
      kind: c.kind === "live online" ? "live" : "text",
      minutes: c.kind === "live online" ? 90 : 12,
      preview: n === 1,
      ...(LESSON_BODY[title] !== undefined ? { body: LESSON_BODY[title] } : {}),
      ...(OPENS[c.id] !== undefined && m >= OPENS[c.id]!.module ? { opens_at: at(OPENS[c.id]!.at) } : {}),
    });
  }
  return { modules, lessons };
}
const lessonLabel = (courseId: string, title: string, lessons: SampleRow[]): string | null => {
  const found = lessons.find((l) => l["course_id"] !== undefined && JSON.stringify(l["course_id"]) === JSON.stringify(ref(`course:${courseId}`)) && l["title"] === title);
  return found === undefined ? null : (found["@label"] as string);
};

// ── classes and sessions ───────────────────────────────────────────────────

const WEEKDAY: Record<string, string> = { Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri", Sat: "sat", Sun: "sun" };
/** The classes the comps run: B1 Evenings this term, the two teen years, German on Saturdays. */
const CLASSED = ["c7", "c8", "c9", "c10"];
const isPast = (date: string, time: string) => `${date} ${time}` < `${TODAY} ${D.CLOCK.time as string}`;

// ── money ───────────────────────────────────────────────────────────────────

interface Payment {
  code: string;
  person: string;
  what: string;
  kind: string;
  gross: number;
  net: number;
  vat: number;
  fee: number;
  date: string;
  time?: string;
  way: string;
  b2b?: boolean;
  affiliate?: string;
  startNow?: string | null;
}
/** The offer each course is sold by. */
const offerOf = (courseId: string) => `offer:${courseId}`;

export function buildSample(): SampleBundle {
  const tables: SampleTable[] = [];
  const put = (ref: string, rows: SampleRow[]) => {
    if (rows.length > 0) tables.push({ ref, rows });
  };

  // ── the school ──
  const S = D.SCHOOL;
  put("settings", [
    {
      "@onlyIfEmpty": true,
      "@fillEmpty": true,
      school_name: S.name,
      address: S.address,
      country: "PT",
      email: "office@example.com",
      // The comps' number, without its SAMPLE mark: a phone column takes digits.
      phone: S.phone.replace(/ \(SAMPLE\)$/, ""),
      zone: S.zone,
      currency: S.currency,
      language: "en",
      minimum_age: S.minimumAge,
      age_of_majority: S.ageOfMajority,
      keep_years: S.keepYears,
      keep_signed_in_days: S.sessionLimits.keepSignedInDays,
      idle_days: S.sessionLimits.idleDays,
      release_day: "mon",
      release_time: "07:00",
      academy_pass: S.gradeScales.academy.pass,
      school_pass: S.gradeScales.school.pass,
      grace_days: 0,
      vat_rate: S.vatOnCourses,
      prices_include_vat: true,
      fernusg_notice: S.fernusgNotice,
      affiliates_on: true,
      affiliate_rate: 20,
      affiliate_hold_days: 30,
      instructor_share: 50,
      tagline: "Languages in Lisbon, in class and online",
      look: "classroom",
    },
  ]);

  put(
    "staff",
    (D.STAFF as { id: string; name: string }[]).map((s) => ({
      "@label": `staff:${s.id}`,
      name: s.name,
      email: emailOf(s.name),
      user_id: who(s.id),
      kind: STAFF_KIND[s.id]!,
      active: true,
      ...(s.id === "kofi" ? { bio: "Phonetics teacher; records short pronunciation courses.", tax_data_at: wall("2026-09-01", "10:00") } : {}),
    })),
  );

  put(
    "people",
    everyone().map(({ key, name }) => {
      const minor = BIRTH[key] !== undefined;
      return {
        "@label": `person:${key}`,
        name,
        email: emailOf(name),
        language: "en",
        // Priyanka was enrolled by the office: her first sign-in asks her age.
        age_confirmed: !minor && name !== "Priyanka Rao",
        birth_date: BIRTH[key] ?? null,
        minor,
        state: "active",
        certificate_name: key === "aylin" ? "full" : "initials",
        // Grace found a course and made her account by herself; the school added the others.
        ...(key === "grace" ? { came_by: "self" } : {}),
        ...(key === "nuno" ? billingRow(nunoBilling()) : {}),
      };
    }).concat(
      // O3s's two invitations: one waiting (it expires after 7 days), one bounced. Neither has signed in yet.
      [
        { key: "mariana", name: "Mariana Leite", email: "mariana.leite@example.com", sent: "2026-10-08", bounced: null },
        { key: "joao", name: "João Brito", email: "joao.brito@example.com", sent: "2026-10-06", bounced: "2026-10-06" },
      ].map((p) => ({
        "@label": `person:${p.key}`,
        name: p.name,
        email: p.email,
        language: "en",
        age_confirmed: false,
        birth_date: null,
        minor: false,
        state: "invited",
        invited_at: wall(p.sent, "11:00"),
        bounced_at: p.bounced === null ? null : wall(p.bounced, "11:02"),
        certificate_name: "initials",
      })) as never[],
    ),
  );

  // ── guardians (D45: two proofs before a link is active) ──
  interface Link { guardian: string; student: string; state: string; invited?: string; mailboxProved: string; confirmed: { by: string; how?: string; on: string } | null; ended?: { by: string; on: string } }
  put(
    "guardian_links",
    (D.GUARDIAN_LINKS as Link[]).map((l) => ({
      created_at: wall(l.invited ?? l.mailboxProved, "18:00"),
      guardian_id: personRef(l.guardian),
      student_id: personRef(l.student),
      state: l.state,
      started_by: l.state === "active" ? "office" : "guardian",
      guardian_proved_at: wall(l.mailboxProved, "18:30"),
      student_accepted_at: l.confirmed?.by === "student" ? wall(l.confirmed.on, "12:00") : null,
      office_confirmed_at: l.confirmed?.by === "office" ? wall(l.confirmed.on, "11:00") : null,
      office_confirmed_by: l.confirmed?.by === "office" ? who("rui") : null,
      office_check: l.confirmed?.how ?? null,
      ended_at: l.ended === undefined ? null : wall(l.ended.on, "17:00"),
      ended_by: l.ended?.by ?? null,
    })),
  );

  // Her link code is the sample's own (a code a sample brings is kept), so Earnings' rows for the sample name her payee by it.
  put("affiliates", [{ "@label": "affiliate:ella", created_at: wall("2026-09-15", "10:00"), person_id: personRef("ella"), code: ELLA_CODE, state: "active", rate: 20 }]);
  put("consents", [{ person_id: personRef("aylin"), purpose: "certificate_name", given_at: wall("2026-09-28", "18:10"), text_version: "2" }]);

  // ── teaching ──
  put(
    "courses",
    COURSES.map((c) => ({
      "@label": `course:${c.id}`,
      created_at: wall("2026-05-04", "10:00"),
      title: c.title,
      subtitle: COURSE_TEXT[c.id]?.subtitle ?? null,
      description: COURSE_TEXT[c.id]?.description ?? "",
      level: c.level,
      subject: c.lang,
      icon: c.icon,
      kind: KIND[c.kind]!,
      open: c.open === true,
      code: c.id.toUpperCase(),
      free_signup: c.free === true,
      credit_able: c.credit === true,
      owner: c.openTeaching === true ? "instructor" : "school",
      instructor_id: c.openTeaching === true ? ref(`staff:${c.teacher!}`) : null,
      state: "published",
      published_at: wall("2026-05-18", "09:00"),
      drip_days: c.id === "c6" ? 7 : null,
      certificate_on: c.kind !== "in person",
      places: c.places ?? null,
      waiting_list_on: c.waiting !== undefined,
      records_sessions: c.recorded === true,
      // The school's scales (P1 S14 "Percent · pass 60"; S14r "Scale 0–20 · pass 10"): a school year's course on 0–20.
      grade_scale: D.GRADEBOOK[c.id as keyof typeof D.GRADEBOOK]?.scale === "0-20" ? "twenty" : "percent",
      pass_mark: D.GRADEBOOK[c.id as keyof typeof D.GRADEBOOK]?.scale === "0-20" ? D.SCHOOL.gradeScales.school.pass : D.SCHOOL.gradeScales.academy.pass,
    })),
  );
  put(
    "course_staff",
    COURSES.flatMap((c) => [
      ...teachersOf(c).map((s) => ({ course_id: ref(`course:${c.id}`), staff_id: ref(`staff:${s}`), role: c.openTeaching === true ? "instructor" : "teacher", grades: true })),
      ...(c.assistant === undefined ? [] : [{ course_id: ref(`course:${c.id}`), staff_id: ref(`staff:${c.assistant}`), role: "assistant", grades: true }]),
    ]),
  );

  // Offers: each paid course; the Work English bundle; the same bundle by the seat, for companies (D60).
  const paid = COURSES.filter((c) => (c.price ?? 0) > 0);
  const work = D.BUNDLES[0] as { id: string; title: string; courses: string[]; price: number };
  put("offers", [
    ...paid.map((c) => ({
      "@label": offerOf(c.id),
      title: c.title,
      course_id: ref(`course:${c.id}`),
      kind: KIND[c.kind]!,
      price: euros(c.price!),
      parts: c.parts?.n ?? 1,
      part_price: c.parts === undefined ? null : euros(c.parts.each),
      // A live offer sells its sessions: what a service started at once keeps on withdrawal (D55).
      sessions: KIND[c.kind] === "recorded" ? null : (c.lessons ?? null),
      state: "on_sale",
    })),
    { "@label": "offer:bundle:work", title: work.title, bundle: true, kind: "recorded", price: euros(work.price), state: "on_sale" },
    { "@label": "offer:seats:work", title: `${work.title} for teams`, bundle: true, kind: "recorded", price: euros(work.price), state: "on_sale", seats: true },
  ]);
  put(
    "offer_courses",
    ["offer:bundle:work", "offer:seats:work"].flatMap((offer) => work.courses.map((c) => ({ offer_id: ref(offer), course_id: ref(`course:${c}`) }))),
  );

  const outlines = COURSES.map(outline);
  const lessons = outlines.flatMap((o) => o.lessons);
  put("modules", outlines.flatMap((o) => o.modules));
  put("lessons", lessons);

  // ── programmes and the calendar ──
  interface Programme { id: string; title: string; kind: string; years?: string[]; courses: string[] }
  const programmes = D.PROGRAMMES as Programme[];
  put(
    "programmes",
    programmes.map((p) => ({ "@label": `programme:${p.id}`, created_at: wall("2026-05-04", "10:00"), title: p.title, kind: p.kind, description: PROGRAMME_TEXT[p.id] ?? "", state: "running", applications_on: p.id === "b1" })),
  );
  const teen = programmes.find((p) => p.id === "teen")!;
  // O1's lines for each year, and the fee each term's invoice charges (the comps' €360.00).
  const CURRICULUM: Record<string, string> = { "Teen A2": "Everyday English, first exams", "Teen B1": "Opinions, letters, longer listening", "Teen B2": "Debate, essays, B2 exam practice" };
  put(
    "year_levels",
    teen.years!.map((name, i) => ({ "@label": yearLabel(name), programme_id: ref("programme:teen"), name, position: i + 1, curriculum: CURRICULUM[name] ?? null, term_fee: 360 })),
  );
  put(
    "programme_courses",
    programmes.flatMap((p) => p.courses.map((c, i) => ({ programme_id: ref(`programme:${p.id}`), course_id: ref(`course:${c}`), year_level_id: COURSES.find((x) => x.id === c)?.year === undefined ? null : ref(yearLabel(COURSES.find((x) => x.id === c)!.year!)), position: i + 1 }))),
  );
  // Last year's Term 3 is the term Leo's report card was written for.
  put("terms", [
    { "@label": "term:t0", name: "Term 3", school_year: "2025/26", starts_on: day("2026-04-13"), ends_on: day("2026-07-10") },
    ...(D.TERMS as { id: string; name: string; from: string; to: string }[]).map((t) => ({ "@label": `term:${t.id}`, name: t.name, school_year: "2026/27", starts_on: day(t.from), ends_on: day(t.to) })),
  ]);
  put("term_breaks", [
    ...(D.BREAKS as { name: string; from: string; to: string }[]).map((b) => ({ name: b.name, kind: "break", from_on: day(b.from), to_on: day(b.to) })),
    ...(D.HOLIDAYS as { date: string; name: string }[]).map((h) => ({ term_id: ref("term:t1"), name: h.name, kind: "holiday", from_on: day(h.date), to_on: day(h.date) })),
  ]);

  const classed = CLASSED.map((id) => COURSES.find((c) => c.id === id)!);
  put(
    "classes",
    classed.map((c) => ({
      "@label": `class:${c.id}`,
      created_at: wall("2026-09-01", "10:00"),
      name: c.year ?? c.title.replace(/ — Term 1$/, ""),
      course_id: ref(`course:${c.id}`),
      term_id: ref("term:t1"),
      year_level_id: c.year === undefined ? null : ref(yearLabel(c.year)),
      room: c.room ?? null,
      meeting_link: c.kind === "live online" ? S.meetingLink : null,
      places: c.places ?? null,
      recorded: c.recorded === true,
      state: "running",
    })),
  );
  const ROSTERS = D.ROSTERS as Record<string, string[]>;
  put(
    "class_members",
    CLASSED.flatMap((c) =>
      ROSTERS[c]!.map((name) => {
        const extra = (D.EXTRA_TIME as { person: string; quizCourse: string; percent: number }[]).find((e) => e.quizCourse === c && keyOf(name) === e.person);
        return { class_id: ref(`class:${c}`), person_id: personRef(name), joined_on: day("2026-09-14"), extra_time: extra?.percent ?? null };
      }),
    ),
  );
  // Each class's lessons, released to the class on its first day (LA1): a class member reads its course through the
  // class, and a lesson's own `opens_at` still holds it back until then.
  put(
    "class_releases",
    CLASSED.flatMap((c) =>
      lessons
        .filter((l) => JSON.stringify(l["course_id"]) === JSON.stringify(ref(`course:${c}`)))
        .map((l) => ({ class_id: ref(`class:${c}`), lesson_id: ref(l["@label"] as string), opens_at: wall("2026-09-14", "08:00") })),
    ),
  );
  put(
    "class_staff",
    classed.flatMap((c) => [
      ...teachersOf(c).map((s) => ({ class_id: ref(`class:${c.id}`), staff_id: ref(`staff:${s}`), role: "teacher", grades: true })),
      ...(c.assistant === undefined ? [] : [{ class_id: ref(`class:${c.id}`), staff_id: ref(`staff:${c.assistant}`), role: "assistant", grades: true }]),
    ]),
  );
  put(
    "timetable_slots",
    classed.flatMap((c) => c.days!.map((d) => ({ "@label": `slot:${c.id}:${d}`, class_id: ref(`class:${c.id}`), weekday: WEEKDAY[d]!, starts: c.from!, ends: c.to!, room: c.room ?? null }))),
  );
  put(
    "timetable_changes",
    (D.TIMETABLE_CHANGES as { course: string; date: string; kind: string; text: string; room?: string; teacher?: string }[]).map((t) => ({
      created_at: wall("2026-10-09", "16:00"),
      class_id: ref(`class:${t.course}`),
      slot_id: ref(`slot:${t.course}:${D.weekday(t.date) as string}`),
      on_date: day(t.date),
      kind: t.kind === "teacher" ? "substitute" : t.kind,
      room: t.room ?? null,
      staff_id: t.teacher === undefined ? null : ref(`staff:${t.teacher}`),
      note: t.text,
    })),
  );
  const SESSIONS = D.SESSIONS as Record<string, { n: number; date: string; from: string; to: string }[]>;
  put(
    "sessions",
    Object.entries(SESSIONS).flatMap(([c, list]) =>
      list.map((s) => ({
        "@label": `session:${c}:${String(s.n)}`,
        class_id: ref(`class:${c}`),
        course_id: ref(`course:${c}`),
        n: s.n,
        starts_at: wall(s.date, s.from),
        ends_at: wall(s.date, s.to),
        meeting_link: c === "c7" ? S.meetingLink : null,
        recorded: c === "c7",
        state: isPast(s.date, s.to) ? "done" : "planned",
      })),
    ),
  );
  put(
    "recordings",
    (D.RECORDINGS as { session: number; date: string; removeOn: string; how: string }[]).map((r) => ({
      created_at: wall(r.date, "21:00"),
      session_id: ref(`session:c7:${String(r.session)}`),
      class_id: ref("class:c7"),
      kind: r.how.startsWith("link") ? "link" : "file",
      link: r.how.startsWith("link") ? `https://meet.example.com/recordings/tessera-b1-${String(r.session)}` : null,
      remove_on: day(r.removeOn),
    })),
  );
  // Attendance as taken by the session code (LA20): B1 Evenings' sessions so far, and Leo's excused Monday.
  const ATTENDANCE = D.ATTENDANCE as Record<string, { name: string; mark: string }[]>;
  const done = SESSIONS["c7"]!.filter((s) => isPast(s.date, s.to)).map((s) => s.n);
  const leoMonday = SESSIONS["c8"]!.find((s) => s.date === "2026-10-12")!;
  put("attendance", [
    ...done.flatMap((n) =>
      // B1 Evenings is recorded: a student who joins by the code was shown the notice first (D19, LM22).
      ATTENDANCE[String(n)]!.map((a) => {
        const s = SESSIONS["c7"]!.find((x) => x.n === n)!;
        return { session_id: ref(`session:c7:${String(n)}`), class_id: ref("class:c7"), person_id: personRef(a.name), mark: a.mark, by: a.mark === "absent" ? "staff" : "code", recorded_notice_at: a.mark === "absent" ? null : wall(s.date, a.mark === "late" ? addMinutes(s.from, 9) : addMinutes(s.from, -2)) };
      }),
    ),
    // The teen classes' week before (P2 F "Leo's week"): everyone present.
    ...(["c8", "c9"] as const).flatMap((c) =>
      SESSIONS[c]!.filter((s) => s.date >= "2026-10-05" && s.date < "2026-10-12").flatMap((s) =>
        ROSTERS[c]!.map((name) => ({ session_id: ref(`session:${c}:${String(s.n)}`), class_id: ref(`class:${c}`), person_id: personRef(name), mark: "present", by: "code" })),
      ),
    ),
    ...ROSTERS["c8"]!.map((name) => ({
      session_id: ref(`session:c8:${String(leoMonday.n)}`),
      class_id: ref("class:c8"),
      person_id: personRef(name),
      mark: keyOf(name) === "leo" ? "excused" : "present",
      by: "staff",
    })),
  ]);
  put(
    "absence_notes",
    (D.ABSENCE_NOTES as { student: string; by: string; dates: string[]; reason: string; note: string; sent: { date: string; time: string }; seenBy: string }[]).map((a) => ({
      created_at: at(a.sent),
      person_id: personRef(a.student),
      guardian_id: personRef(a.by),
      from_on: day(a.dates[0]!),
      to_on: day(a.dates[a.dates.length - 1]!),
      reason: a.reason.toLowerCase() === "family" ? "family" : "other",
      note: a.note === "" ? null : a.note,
      seen_by: who(a.seenBy),
      seen_at: wall("2026-10-12", "08:10"),
    })),
  );
  put(
    "applications",
    (D.APPLICATIONS as { person: string; sent: string; state: string }[]).map((a) => ({ created_at: wall(a.sent, "11:30"), person_id: personRef(a.person), programme_id: ref("programme:b1"), term_id: ref("term:t2"), state: "sent" })),
  );
  // Aylin's saved courses (P1 S17), newest first on the screen.
  put(
    "saved_courses",
    (["c7", "c10", "c3"] as const).map((c, i) => ({ created_at: wall("2026-10-0" + String(5 + i), "20:00"), person_id: personRef("aylin"), course_id: ref(`course:${c}`), saved: true })),
  );

  // ── money: purchases and their payments (the payments the comps list, bar membership periods and the seats' invoice) ──
  const payments = (D.PAYMENTS as Payment[]).filter((p) => !p.what.startsWith("plan:") && p.what !== "seats");
  const refunds = D.REFUNDS as { payment: string; amount: number; date: string; why: string }[];
  const withdrawals = D.WITHDRAWALS as { person: string; course: string; kind: string; bought: { date: string; time: string }; sessionsHeld?: number; of?: number; received: { date: string; time: string }; refundBy: string; refunded: string; kept: number; back: number }[];
  // One purchase per person and course: Aylin's parts are two payments of one purchase.
  const purchases = new Map<string, Payment[]>();
  for (const p of payments) purchases.set(`${keyOf(p.person)}:${p.what}`, [...(purchases.get(`${keyOf(p.person)}:${p.what}`) ?? []), p]);
  const purchaseLabel = (person: string, courseId: string) => `purchase:${keyOf(person)}:${courseId}`;
  // Ella's link's clicks (D49): Hugo's, and Ella's own (no commission); kept before the purchases that name them.
  const hugo = payments.find((p) => p.person === "hugo")!;
  const ellaOwn = payments.find((p) => p.person === "ella")!;
  put("referrals", [
    { "@label": "referral:hugo", created_at: wall(hugo.date, "09:40"), affiliate_id: ref("affiliate:ella"), person_id: personRef("hugo"), state: "bought", payable_at: wall(D.addDays(hugo.date, 30) as string, "00:00") },
    { "@label": "referral:ella", created_at: wall(ellaOwn.date, "09:40"), affiliate_id: ref("affiliate:ella"), person_id: personRef("ella"), state: "refused", refused_why: "No commission on your own purchase" },
  ]);
  put(
    "purchases",
    [...purchases.values()].map((list) => {
      const first = list[0]!;
      const c = COURSES.find((x) => x.id === first.what)!;
      const price = c.price!;
      const net = D.netOf(price) as number;
      const refunded = list.some((p) => refunds.some((r) => r.payment === p.code));
      const withdrawn = withdrawals.some((w) => w.person === keyOf(first.person) && w.course === c.id);
      // The start-now box (D13): as the comps record it, else ticked on a recorded course nobody gave back. Hugo did not
      // tick it (P5 S5 Confirmed "Start now: Not asked"), so his purchase is inside its 14 days (P5 S20s Withdraw).
      const notAsked = keyOf(first.person) === "hugo";
      const startNow = first.startNow !== undefined ? first.startNow : c.kind === "recorded" && !withdrawn && !refunded && !notAsked ? "digital" : null;
      return {
        "@label": purchaseLabel(first.person, c.id),
        created_at: wall(first.date, first.time ?? "10:00"),
        buyer_id: personRef(first.person),
        learner_id: personRef(first.person),
        offer_id: ref(offerOf(c.id)),
        kind: KIND[c.kind]!,
        // The rule as sold (P5 S20m): a recorded course has the 14 days; a course with sessions refunds those not yet held.
        refund_rule: KIND[c.kind] === "recorded" ? "14 days, never below the law" : "For sessions not yet held",
        price: euros(price),
        net: euros(net),
        vat: euros(price - net),
        vat_rate: S.vatOnCourses,
        tax_class: "standard",
        currency: S.currency,
        parts: c.parts?.n ?? 1,
        parts_paid: list.length,
        buyer_country: "PT",
        country_proofs: "billing address, card country",
        start_now: startNow,
        start_now_at: startNow === null ? null : wall(first.date, first.time ?? "10:00"),
        legal_version: "2",
        // No commission on one's own purchase (D49): Ella's own came through her link, and names no affiliate.
        affiliate_id: first.affiliate === undefined || first.affiliate === keyOf(first.person) ? null : ref(`affiliate:${first.affiliate}`),
        // The click it came through, kept on the server (D49): Hugo's and Ella's own came through Ella's link.
        referral_id: first.affiliate === undefined || first.affiliate === keyOf(first.person) ? null : ref(`referral:${keyOf(first.person)}`),
        state: withdrawn ? "withdrawn" : refunded ? "refunded" : c.parts !== undefined && list.length < c.parts.n ? "part_paid" : "paid",
        // When it was paid (a payment stamps it; the sample is history, so it says it): a bundle opens only once paid.
        paid_at: wall(first.date, first.time ?? "10:00"),
      };
    }),
  );
  put(
    "payments",
    payments.map((p, i) => {
      const refund = refunds.find((r) => r.payment === p.code);
      const list = purchases.get(`${keyOf(p.person)}:${p.what}`)!;
      return {
        created_at: wall(p.date, p.time ?? "10:00"),
        purchase_id: ref(purchaseLabel(p.person, p.what)),
        amount: euros(p.gross),
        currency: S.currency,
        part: list.length > 1 ? list.indexOf(p) + 1 : null,
        method: "online",
        paid_at: wall(p.date, p.time ?? "10:00"),
        fee: euros(p.fee),
        refunded: refund === undefined ? 0 : euros(refund.amount),
        payment_ref: `pi_sample_${String(1001 + i)}`,
        provider: p.way.includes("PayPal") ? "payments-paypal" : "payments-stripe",
        recorded_by: "Adminium",
      };
    }),
  );
  put(
    "withdrawals",
    withdrawals.map((w) => ({
      created_at: at(w.received),
      purchase_id: ref(purchaseLabel(w.person, w.course)),
      person_id: personRef(w.person),
      received_at: at(w.received),
      refund_by: wall(w.refundBy, w.received.time),
      kind: w.kind === "service" ? "service" : null,
      sessions_had: w.sessionsHeld ?? null,
      sessions_of: w.of ?? null,
      kept: euros(w.kept),
      refund: euros(w.back),
      refunded_at: wall(w.refunded, "10:00"),
      state: "refunded",
    })),
  );
  // The share rules (D.SHARE_RULES) are Earnings' own (`rules`), not the app's: the sample adds none (LA28).

  // ── memberships: the plans and what they open (the members wait: see the header) ──
  interface Plan { id: string; name: string; price: number; covers?: string[]; credits?: number; text: string }
  const plans = D.PLANS as Plan[];
  put(
    "membership_plans",
    [
    ...plans.map((p, i) => ({
      "@label": `plan:${p.id}`,
      created_at: wall("2026-07-01", "10:00"),
      name: p.name,
      description: p.text,
      price: euros(p.price),
      period: "month",
      period_count: 1,
      covers: p.credits === undefined ? "collection" : "credits",
      credits: p.credits ?? null,
      content_kind: "recorded",
      active: true,
      sort: i + 1,
    })),
    // Each course sold in parts (D36): a plan of that one course in as many monthly parts, never on the plans page.
    ...COURSES.filter((c) => c.parts !== undefined).map((c, i) => ({
      "@label": `plan:parts:${c.id}`,
      created_at: wall("2026-07-01", "10:00"),
      name: `${c.title} in ${String(c.parts!.n)} parts`,
      description: `${c.title}, paid in ${String(c.parts!.n)} monthly parts`,
      price: euros(c.parts!.each),
      period: "month",
      period_count: 1,
      covers: "collection",
      credits: null,
      content_kind: KIND[c.kind] === "recorded" ? "recorded" : "live",
      max_periods: c.parts!.n,
      parts_course_id: ref(`course:${c.id}`),
      active: true,
      sort: 100 + i,
    })),
    ],
  );
  put("plan_courses", [
    ...plans.flatMap((p) => (p.covers ?? []).map((c) => ({ plan_id: ref(`plan:${p.id}`), course_id: ref(`course:${c}`) }))),
    ...COURSES.filter((c) => c.parts !== undefined).map((c) => ({ plan_id: ref(`plan:parts:${c.id}`), course_id: ref(`course:${c.id}`) })),
  ]);

  // ── the members, their periods and credits (LA28: recorded as Adminium's own test memberships) ──
  // Rafael and Mei are named on O10 by their names: the students of B1 Evenings and German on Saturdays.
  interface Member { person: string; name?: string; plan: string; status: string; since: string; paidThrough: string; periods: string[] }
  const members = D.MEMBERSHIPS as Member[];
  const monthEnd = (start: string) => D.addDays(`${start.slice(0, 7) === "2026-12" ? "2027-01" : `2026-${String(Number(start.slice(5, 7)) + 1).padStart(2, "0")}`}-01`, -1) as string;
  put(
    "memberships",
    members.map((m) => ({
      "@label": `member:${m.person}`,
      joined_at: wall(m.since, "10:00"),
      person_id: personRef(m.name ?? m.person),
      email: emailOf(m.name ?? (D.person(m.person) as { name: string }).name),
      plan_id: ref(`plan:${m.plan}`),
      status: m.status === "current" ? "active" : m.status,
      paid_through: day(m.paidThrough),
      renews_at: m.status === "current" ? wall(D.addDays(m.paidThrough, 1) as string, "00:00") : null,
      way: "provider",
    })),
  );
  put(
    "membership_periods",
    members.flatMap((m) =>
      m.periods.map((start) => ({
        created_at: wall(start, "00:05"),
        membership_id: ref(`member:${m.person}`),
        plan_id: ref(`plan:${m.plan}`),
        kind: "period",
        starts_on: day(start),
        ends_on: day(monthEnd(start)),
        amount: euros(plans.find((p) => p.id === m.plan)!.price),
        due: 0,
        state: "paid",
      })),
    ),
  );
  interface Credit { person: string; period: string; used: { course: string; on: string }[]; closedOn?: string }
  put(
    "course_unlocks",
    (D.CREDITS as Credit[]).flatMap((c) =>
      c.used.map((u) => ({
        created_at: wall(u.on, "10:00"),
        person_id: personRef(c.person),
        course_id: ref(`course:${u.course}`),
        membership_id: ref(`member:${c.person}`),
        period: c.period,
        // A credit's course closes with its membership (D35): Tom's, recalled when his lapsed.
        recalled_at: c.closedOn === undefined ? null : wall(c.closedOn, "23:59"),
      })),
    ),
  );

  // ── access ──
  const WAY: Record<string, string> = {
    "Paid once": "paid",
    "A Pick 3 credit": "credit",
    "Paying in parts": "parts",
    "Free with sign-up": "free",
    "Enrolled by the office": "office",
    "Library membership": "membership",
    "Company seats": "seat",
  };
  interface Enrolment { person: string; course: string; way: string; from: string; to?: string; writtenBy: string; completed?: string; progress?: [number, number]; closed?: string }
  const enrolments = D.ENROLMENTS as Enrolment[];
  const listed = new Set(enrolments.map((e) => `${e.person}:${e.course}`));
  const lessonsOf = (courseId: string) => COURSES.find((c) => c.id === courseId)!.lessons ?? 0;
  put("enrolments", [
    ...enrolments.map((e) => ({
      "@label": `enrolment:${e.person}:${e.course}`,
      created_at: wall(e.from, "10:00"),
      person_id: personRef(e.person),
      course_id: ref(`course:${e.course}`),
      class_id: CLASSED.includes(e.course) ? ref(`class:${e.course}`) : null,
      way: WAY[e.way]!,
      purchase_id: purchases.has(`${e.person}:${e.course}`) ? ref(purchaseLabel(e.person, e.course)) : null,
      // A plan's course names the membership whose plan opened it (LA60): open only while that membership is current.
      membership_id: WAY[e.way] === "membership" ? ref(`member:${e.person}`) : null,
      written_by: e.writtenBy.startsWith("staff:") ? "staff" : e.writtenBy,
      starts_at: wall(e.from, "10:00"),
      ends_at: e.to === undefined ? null : wall(e.to, "23:59"),
      state: e.to !== undefined && e.to < TODAY ? "ended" : "active",
      ended_why: e.closed === undefined ? null : e.closed === "membership ended" ? "membership_ended" : "withdrawn",
      ended_at: e.to === undefined ? null : wall(e.to, "23:59"),
      lessons_done: e.completed !== undefined ? lessonsOf(e.course) : (e.progress?.[0] ?? 0),
      lessons_of: lessonsOf(e.course),
      completed_at: e.completed === undefined ? null : wall(e.completed, "18:05"),
    })),
    // The rest of each class: the office enrols the teen years; the evening and Saturday courses were bought.
    ...CLASSED.flatMap((c) =>
      ROSTERS[c]!.filter((name) => !listed.has(`${keyOf(name)}:${c}`)).map((name) => ({
        created_at: wall("2026-09-02", "10:00"),
        person_id: personRef(name),
        course_id: ref(`course:${c}`),
        class_id: ref(`class:${c}`),
        way: c === "c8" || c === "c9" ? "office" : "paid",
        written_by: c === "c8" || c === "c9" ? "staff" : "payments",
        starts_at: wall("2026-09-02", "10:00"),
        state: "active",
        lessons_of: lessonsOf(c),
      })),
    ),
  ]);

  // Company seats: Harbourline's ten, opened by its paid invoice (D41); seven holders, one invite out.
  const seats = D.SEATS as { company: string; buyer: string; bought: number; holders: { id: string; name: string; status: string }[]; invitePending: { sent: string } };
  const nuno = D.person("nuno") as { company: string; vat: string };
  put("seats", [
    { "@label": "seats:harbourline", created_at: wall("2026-10-01", "15:00"), buyer_id: personRef("nuno"), offer_id: ref("offer:seats:work"), company: seats.company, vat_number: nuno.vat.replace(/[^A-Z0-9]/g, ""), company_country: "ES", count: seats.bought, opened_at: wall("2026-10-02", "11:00"), state: "open" },
  ]);
  put("seat_holders", [
    ...seats.holders.map((h) => ({
      seat_id: ref("seats:harbourline"),
      email: emailOf(h.name),
      invited_at: wall("2026-10-02", "11:30"),
      accepted_at: h.status === "Not started" ? null : wall("2026-10-03", "09:00"),
    })),
    { seat_id: ref("seats:harbourline"), email: "new.colleague@example.com", invited_at: wall(seats.invitePending.sent, "10:00") },
  ]);
  // ── fees (O5, the Fees part; left out with it where Invoices is not here) ──
  // The comps' invoices on the Invoices shape: Teen B1's twelve term fees, each billed to the student's guardian where
  // the student has one and to the student otherwise, eleven paid by bank transfer; Harbourline's ten seats, reverse
  // charge; and Maya's credit note for her two weeks late. Adminium works out each total and balance as it adds them.
  type Fee = { no: string; to: string; student?: string; what: string; amount: number; state: "paid" | "due"; due?: string; paid?: string | null; seats?: number; perSeat?: number; reverseCharge?: boolean };
  const guardianOf = (student: string) => (D.GUARDIAN_LINKS as Link[]).find((l) => l.student === keyOf(student) || l.student === student)?.guardian;
  const nameOf = (key: string | undefined) => everyone().find((p) => p.key === key)?.name ?? key ?? null;
  const term1 = (D.TERMS as { from: string; to: string }[])[0]!;
  const fees = D.INVOICES as Fee[];
  const feeLabel = (no: string) => `fee:${no}`;
  put(
    "fee_invoices",
    fees.map((f) => ({
      "@label": feeLabel(f.no),
      // Off the real series: the comps' own numbers.
      number_seq: null,
      number: f.no,
      title: f.what,
      status: "sent",
      issued_on: "2026-09-15",
      terms: "net30",
      due_on: f.due ?? "2026-10-15",
      sent_at: wall("2026-09-15", "09:00"),
      currency: S.currency,
      buyer_id: f.student === undefined ? personRef("nuno") : personRef(guardianOf(f.student) ?? f.student),
      student_id: f.student === undefined ? null : personRef(f.student),
      course_id: f.student === undefined ? null : ref("course:c8"),
      class_id: f.student === undefined ? null : ref("class:c8"),
      // Whom it was made out to, kept as it was sent.
      ...(f.reverseCharge === true
        ? { tax_note: "reverse-charge", ...onInvoice(nunoBilling(), "", { order: "", from: "", to: "" }) }
        : { billed_to: nameOf(guardianOf(f.student ?? "") ?? f.student), buyer_private: true, service_from: term1.from, service_to: term1.to }),
    })),
  );
  put(
    "fee_invoice_lines",
    fees.map((f) => ({ document_id: ref(feeLabel(f.no)), position: 1, description: f.what, qty: f.seats ?? 1, rate: euros(f.perSeat ?? f.amount) })),
  );
  put(
    "fee_invoice_payments",
    fees.filter((f) => f.state === "paid").map((f) => ({ "@label": `fee-paid:${f.no}`, number_seq: null, document_id: ref(feeLabel(f.no)), amount: euros(f.amount), method: "bank-transfer", paid_on: f.paid ?? "2026-09-18", voided: false })),
  );
  put(
    "fee_credit_notes",
    (D.CREDIT_NOTES as { no: string; invoice: string; amount: number; date: string; why: string }[]).map((c) => ({ number_seq: null, number: c.no, document_id: ref(feeLabel(c.invoice)), payment_id: ref(`fee-paid:${c.invoice}`), amount: euros(c.amount), reason: c.why, issued_on: c.date })),
  );

  const c10 = COURSES.find((c) => c.id === "c10")!;
  put(
    "waiting_list",
    c10.waiting!.map((name, i) => ({ created_at: wall("2026-09-20", `1${String(i)}:00`), course_id: ref("course:c10"), class_id: ref("class:c10"), person_id: personRef(name), state: "waiting" })),
  );
  // Progress the comps show: Aylin's three courses on the go and the one she finished; Tom's, kept after his credit closed (D35).
  const progressRows = (person: string, courseId: string, count: number, from: string, ticked = false): SampleRow[] =>
    Array.from({ length: count }, (_, i) => ({
      person_id: personRef(person),
      course_id: ref(`course:${courseId}`),
      lesson_id: ref(`lesson:${courseId}:${String(i + 1)}`),
      seconds: 720,
      completed_at: wall(D.addDays(from, i) as string, "21:00"),
      completed_by: "time",
      ...(ticked ? { marked_done_at: wall(D.addDays(from, i) as string, "21:00") } : {}),
      seen_at: wall(D.addDays(from, i) as string, "21:00"),
    }));
  put("progress", [
    // S8: Aylin stopped "Making polite requests" at 6:42.
    { person_id: personRef("aylin"), course_id: ref("course:c7"), lesson_id: ref(lessonLabel("c7", "Making polite requests", lessons)!), seconds: 402, position: 402, seen_at: wall("2026-10-12", "21:30") },
    ...progressRows("aylin", "c7", 9, "2026-09-14"),
    ...progressRows("aylin", "c1", lessonsOf("c1"), "2026-06-03", true), ...progressRows("aylin", "c2", 3, "2026-10-03"), ...progressRows("aylin", "c6", 3, "2026-09-21"), ...progressRows("tom", "c3", 4, "2026-09-04")]);

  put(
    "approvals",
    (D.APPROVALS as { student: string; guardian: string; course: string; asked: { date: string; time: string }; state: string }[]).map((a) => ({
      created_at: at(a.asked),
      student_id: personRef(a.student),
      asked_guardian_id: personRef(a.guardian),
      offer_id: ref(offerOf(a.course)),
      course_id: ref(`course:${a.course}`),
      state: a.state,
    })),
  );
  put(
    "year_moves",
    (D.YEAR_MOVES as { student: string; from: string; to: string; year: string; kind: string }[]).map((y) => ({
      created_at: wall("2026-07-10", "12:00"),
      person_id: personRef(y.student),
      from_year_id: ref(yearLabel(y.from)),
      to_year_id: ref(yearLabel(y.to)),
      school_year: y.year,
      kind: y.kind.toLowerCase(),
      decided_by: who("ines"),
    })),
  );

  // ── work ──
  interface Quiz { id: string; course: string; title: string; minutes: number; attempts: number; opens: { date: string; time: string }; closes: { date: string; time: string }; poolDraw: { draw: number; of: number } | null; questions?: { points: number }[] }
  const quizzes = D.QUIZZES as Quiz[];
  const assignmentsDue = D.ASSIGNMENTS as { id: string; course: string; title: string; due: { date: string; time: string }; draft?: { person: string; saved: { date: string; time: string } }; extensions: { person: string; to: { date: string; time: string } }[] }[];
  const peer = D.PEER_REVIEWS as { id: string; course: string; title: string; ends: { date: string; time: string }; reviewer: string; toReview: number; done: number }[];
  // P1 S12: the questions a reviewer answers (feedback, never a mark).
  put(
    "rubrics",
    peer.map((p) => ({
      "@label": `rubric:${p.id}`,
      course_id: ref(`course:${p.course}`),
      title: `${p.title} · feedback`,
      criteria: ["Is the opinion clear in the first sentence?", "Are there two reasons with examples?", "Is there a sentence for the other side?"].map((name) => ({ name, levels: ["Yes", "Partly", "Not yet"].map((label) => ({ label, points: 0 })) })),
    })),
  );
  put("assignments", [
    ...quizzes.map((q) => ({
      "@label": `assignment:${q.id}`,
      created_at: wall("2026-10-05", "10:00"),
      course_id: ref(`course:${q.course}`),
      kind: "quiz",
      title: q.title,
      opens_at: at(q.opens),
      due_at: at(q.closes),
      points: (q.questions ?? []).reduce((sum, x) => sum + x.points, 0) || null,
      attempts: q.attempts,
      minutes: q.minutes,
      pool_draw: q.poolDraw?.draw ?? null,
      reveal: "after_close",
      locked: true,
    })),
    ...assignmentsDue.map((a) => ({ "@label": `assignment:${a.id}`, created_at: wall("2026-10-06", "10:00"), course_id: ref(`course:${a.course}`), kind: "work", title: a.title, instructions: BRIEFS[a.title] ?? null, due_at: at(a.due), points: 20 })),
    ...peer.map((p) => ({ "@label": `assignment:${p.id}`, created_at: wall("2026-10-01", "10:00"), course_id: ref(`course:${p.course}`), kind: "peer", title: p.title, due_at: wall("2026-10-08", "23:59"), peer_count: p.toReview, peer_ends_at: at(p.ends), rubric_id: ref(`rubric:${p.id}`) })),
  ]);
  // Attempts: Aylin's (scored part 14 of 18, the essay waiting) and the other essays in the grading queue.
  const queue = D.GRADING_QUEUE as { person: string; item: string; handedIn: { date: string; time: string } }[];
  const aylin = (D.ATTEMPTS as { quiz: string; person: string; n: number; started: { date: string; time: string }; handedIn: { date: string; time: string } }[])[0]!;
  put("attempts", [
    { created_at: at(aylin.started), assignment_id: ref(`assignment:${aylin.quiz}`), course_id: ref("course:c7"), person_id: personRef("aylin"), n: aylin.n, started_at: at(aylin.started), handed_in_at: at(aylin.handedIn), state: "scored", score: 14, score_of: 18, essay_waiting: true },
    ...queue
      .filter((q) => q.item.startsWith("Unit 4 check") && keyOf(q.person) !== "aylin")
      .map((q) => ({ created_at: at(q.handedIn), assignment_id: ref("assignment:q-u4"), course_id: ref("course:c7"), person_id: personRef(q.person), n: 1, started_at: wall(q.handedIn.date, "00:00"), handed_in_at: at(q.handedIn), state: "scored", essay_waiting: true })),
  ]);
  // Submissions: Aylin's draft, and the opinion paragraphs Aylin reviews (Elif's is in the grading queue).
  const elif = queue.find((q) => q.item === "Unit 3 opinion paragraph")!;
  const PARAGRAPHS = [elif.person, "Tiago Almeida"];
  put("submissions", [
    ...assignmentsDue.filter((a) => a.draft !== undefined).map((a) => ({ created_at: at(a.draft!.saved), assignment_id: ref(`assignment:${a.id}`), course_id: ref(`course:${a.course}`), person_id: personRef(a.draft!.person), state: "draft", body: "Dear Sir or Madam,\nI am writing to complain about order 4471, which arrived nine days late…", saved_at: at(a.draft!.saved) })),
    ...PARAGRAPHS.map((name, i) => ({
      "@label": `submission:pr-u3:${String(i)}`,
      created_at: i === 0 ? at(elif.handedIn) : wall("2026-10-08", "21:15"),
      assignment_id: ref("assignment:pr-u3"),
      course_id: ref("course:c7"),
      person_id: personRef(name),
      state: "handed_in",
      body: i === 0 ? "In my opinion, working from home suits some jobs better than others…" : "In my opinion, working from home is better for most people. First, you save time… Second, it is quieter… However, some people feel lonely.",
      handed_in_at: i === 0 ? at(elif.handedIn) : wall("2026-10-08", "21:15"),
    })),
  ]);
  const pr = peer[0]!;
  put(
    "peer_assignments",
    PARAGRAPHS.map((_, i) => ({ "@label": `peer:${String(i)}`, assignment_id: ref(`assignment:${pr.id}`), course_id: ref(`course:${pr.course}`), submission_id: ref(`submission:pr-u3:${String(i)}`), reviewer_id: personRef(pr.reviewer), due_at: at(pr.ends) })),
  );
  put(
    "peer_reviews",
    Array.from({ length: pr.done }, (_, i) => ({ created_at: wall("2026-10-12", "20:30"), peer_assignment_id: ref(`peer:${String(i)}`), course_id: ref(`course:${pr.course}`), feedback: "Your opinion is clear in the first line. Give one more example.", submitted_at: wall("2026-10-12", "20:45") })),
  );
  put("extensions", [
    ...assignmentsDue.flatMap((a) => a.extensions.map((x) => ({ created_at: wall("2026-10-09", "12:00"), assignment_id: ref(`assignment:${a.id}`), person_id: personRef(x.person), until: at(x.to), state: "granted", decided_by: who("daniel") }))),
    ...(D.EXTENSION_REQUESTS as { person: string; assignment: string; asked: string; until: string }[]).map((x) => ({ created_at: wall(x.asked, "19:00"), assignment_id: ref(`assignment:${x.assignment}`), person_id: personRef(x.person), until: wall(x.until, "23:59"), state: "asked" })),
  ]);

  // Gradebooks: B1 Evenings in percent, Teen B1 on 0–20.
  const book = D.GRADEBOOK as Record<string, { scale: string; categories: [string, number][]; items: [string, string][]; marks: Record<string, (number | null)[]> }>;
  const teacherOf = (c: string) => teachersOf(COURSES.find((x) => x.id === c)!)[0]!;
  put(
    "grade_categories",
    Object.entries(book).flatMap(([c, g]) => g.categories.map(([name, weight], i) => ({ "@label": `category:${c}:${name}`, course_id: ref(`course:${c}`), name, weight, position: i + 1 }))),
  );
  put(
    "grade_items",
    Object.entries(book).flatMap(([c, g]) =>
      g.items.map(([title, category], i) => ({
        "@label": `item:${c}:${String(i)}`,
        course_id: ref(`course:${c}`),
        category_id: ref(`category:${c}:${category}`),
        assignment_id: title === "Vocabulary 3" ? ref("assignment:q-v3") : null,
        title,
        out_of: g.scale === "percent" ? 100 : 20,
        position: i + 1,
        typed: /\(paper\)/.test(title),
      })),
    ),
  );
  put(
    "grades",
    Object.entries(book).flatMap(([c, g]) =>
      Object.entries(g.marks).flatMap(([name, marks]) =>
        marks.flatMap((mark, i) =>
          mark === null ? [] : [{ created_at: wall("2026-10-09", "18:00"), grade_item_id: ref(`item:${c}:${String(i)}`), course_id: ref(`course:${c}`), person_id: personRef(name), mark, graded_by: who(teacherOf(c)), graded_at: wall("2026-10-09", "18:00"), released: true }],
        ),
      ),
    ),
  );

  // Report cards: Leo's last summer, and Term 1's in draft for Teen B1.
  interface Card { student?: string; course?: string; title: string; published?: string; state?: string; due?: string; scale: string; lines?: [string, number, string][]; attendance?: number; comment?: string; teacher?: string; outcome?: string }
  const cards = D.REPORT_CARDS as Card[];
  const last = cards.find((c) => c.student !== undefined)!;
  const draft = cards.find((c) => c.course !== undefined)!;
  put("report_cards", [
    { "@label": "card:leo:t0", created_at: wall("2026-07-06", "10:00"), person_id: personRef(last.student!), term_id: ref("term:t0"), title: last.title, scale: "twenty", pass_mark: D.SCHOOL.gradeScales.school.pass, attendance: last.attendance!, comment: last.comment!, outcome: last.outcome!, state: "published", published_at: wall(last.published!, "12:00"), teacher: who(last.teacher!) },
    { created_at: wall("2026-10-12", "10:00"), person_id: personRef("leo"), class_id: ref(`class:${draft.course!}`), term_id: ref("term:t1"), title: draft.title, scale: "twenty", pass_mark: D.SCHOOL.gradeScales.school.pass, state: "draft", due_on: day(draft.due!), teacher: who(teacherOf(draft.course!)) },
  ]);
  put(
    "report_card_lines",
    last.lines!.map(([area, mark, comment], i) => ({ report_card_id: ref("card:leo:t0"), area, mark, comment, position: i + 1 })),
  );
  put(
    "certificates",
    (D.CERTIFICATES as { person: string; course?: string; title?: string; on: string }[]).map((c) => ({
      created_at: wall(c.on, "18:05"),
      person_id: personRef(c.person),
      course_id: c.course === undefined ? null : ref(`course:${c.course}`),
      report_card_id: c.course === undefined ? ref("card:leo:t0") : null,
      // The completed enrolment it was issued for (LA32): Adminium makes no second one for it.
      enrolment_id: c.course !== undefined && (D.ENROLMENTS as { person: string; course: string }[]).some((e) => e.person === c.person && e.course === c.course) ? ref(`enrolment:${c.person}:${c.course}`) : null,
      title: c.title ?? COURSES.find((x) => x.id === c.course)!.title,
      issued_on: day(c.on),
    })),
  );

  // S8 (P1): Aylin's place in "Making polite requests" (resume at 6:42 of 14:05), its video and her two notes;
  // "Complaints" asks for it first (S8s Prerequisite).
  const polite = lessonLabel("c7", "Making polite requests", lessons)!;
  const complaints = lessonLabel("c7", "Complaints", lessons)!;
  put("lesson_media", [{ lesson_id: ref(polite), course_id: ref("course:c7"), kind: "video", captions_language: "en", seconds: 845, position: 1 }]);
  put("lesson_prerequisites", [{ course_id: ref("course:c7"), lesson_id: ref(complaints), needs_lesson_id: ref(polite) }]);
  put("notes", [
    { created_at: wall("2026-10-12", "21:14"), person_id: personRef("aylin"), course_id: ref("course:c7"), lesson_id: ref(polite), at_second: 130, body: "Could you… vs Would you mind…" },
    { created_at: wall("2026-10-12", "21:20"), person_id: personRef("aylin"), course_id: ref("course:c7"), lesson_id: ref(polite), at_second: 355, body: '"I was wondering if" sounds softer' },
  ]);

  // S10 (P1): B1 Evenings' Room A, seven of the class, and its posts.
  put("rooms", [{ "@label": "room:b1-a", class_id: ref("class:c7"), course_id: ref("course:c7"), name: "B1 Evenings — Room A", open: true, meeting_link: "https://meet.example.com/tessera-b1-room-a" }]);
  put(
    "room_members",
    (D.ROSTERS as Record<string, string[]>)["c7"]!.filter((n) => ["Aylin Demir", "Mei Lin", "Kenji Sato", "Joana Pires", "Rafael Gomes", "Amara Okeke", "Elif Kaya"].includes(n)).map((n) => ({ room_id: ref("room:b1-a"), person_id: personRef(n) })),
  );

  // ── talk ──
  interface Post { id: string; course: string; lesson: string; by: string; at: { date: string; time: string }; text: string; answer?: { by: string; at: { date: string; time: string }; text: string }; hidden?: { reason: string; by: string } }
  const posts = D.POSTS as Post[];
  const postLesson = (p: Post) => {
    const title = p.lesson.split(" · ")[1];
    const label = title === undefined ? null : lessonLabel(p.course, title, lessons);
    return label === null ? null : ref(label);
  };
  put("posts", [
    ...posts.map((p) => ({
      "@label": `post:${p.id}`,
      created_at: at(p.at),
      course_id: ref(`course:${p.course}`),
      lesson_id: postLesson(p),
      person_id: personRef(p.by),
      body: p.hidden === undefined ? p.text : "Anyone selling a used bike?",
      hidden: p.hidden !== undefined,
      answered_at: p.answer === undefined ? null : at(p.answer.at),
    })),
    ...posts
      .filter((p) => p.answer !== undefined)
      .map((p) => ({ created_at: at(p.answer!.at), course_id: ref(`course:${p.course}`), lesson_id: postLesson(p), parent_id: ref(`post:${p.id}`), staff_author: who(p.answer!.by), body: p.answer!.text })),
    // S10: Room A's posts.
    ...(
      [
        ["Mei Lin", "09:12", "Anyone free Wednesday 18:00 to practise the meeting phrases?"],
        ["Kenji Sato", "10:40", "Yes! I can do 18:00."],
        ["Aylin Demir", "11:02", "Me too. I'll bring the Unit 4 list."],
      ] as const
    ).map(([by, time, body]) => ({ created_at: wall("2026-10-12", time), course_id: ref("course:c7"), room_id: ref("room:b1-a"), person_id: personRef(by), body })),
  ]);
  const hidden = posts.filter((p) => p.hidden !== undefined);
  put(
    "reports",
    hidden.map((p) => ({ "@label": `report:${p.id}`, created_at: wall(p.at.date, "12:30"), post_id: ref(`post:${p.id}`), reporter_id: personRef("Chiara Bianchi"), reason: "off_topic", state: "decided" })),
  );
  put(
    "report_decisions",
    hidden.map((p) => ({ created_at: wall(p.at.date, "14:00"), report_id: ref(`report:${p.id}`), decision: "hidden", reason: p.hidden!.reason, decided_by: who(p.hidden!.by) })),
  );
  // S19 (P1): Leo's messages: Marta about Room 4 (his guardian copied, D17), and the office about his invoice.
  put("conversations", [
    { "@label": "conv:leo-marta", created_at: wall("2026-10-12", "17:50"), person_id: personRef("leo"), course_id: ref("course:c8"), subject: "Room 4 on Wednesday", copies_guardian: true, state: "open" },
    { "@label": "conv:leo-office", created_at: wall("2026-10-12", "10:05"), person_id: personRef("leo"), course_id: null, subject: "Your term 1 invoice", copies_guardian: true, state: "closed" },
  ]);
  put("conversation_messages", [
    { created_at: wall("2026-10-12", "10:05"), conversation_id: ref("conv:leo-office"), from: "staff", staff_author: who("rui"), body: "Your term 1 invoice is paid. Thank you.", read_at: wall("2026-10-12", "16:40") },
    { created_at: wall("2026-10-12", "17:50"), conversation_id: ref("conv:leo-marta"), from: "staff", staff_author: who("marta"), body: "Wednesday we meet in Room 4. Bring your reading log.", read_at: wall("2026-10-12", "18:15") },
    { created_at: wall("2026-10-12", "18:20"), conversation_id: ref("conv:leo-marta"), from: "person", body: "OK, thank you!" },
  ]);

  put(
    "announcements",
    (D.ANNOUNCEMENTS as { to: string; by: string; at: { date: string; time: string }; text: string }[]).map((a) => ({
      created_at: at(a.at),
      audience: "class",
      course_id: ref("course:c8"),
      class_id: ref("class:c8"),
      title: "Room 4 on Wednesday",
      body: a.text,
      sent_at: at(a.at),
      sent_by: who(a.by),
    })),
  );

  return { format: SAMPLE_FORMAT, app: "learning-platform", weekAnchor: "tue", assets: {}, tables };
}

/**
 * The sample's rows for Earnings (LA58, Adminium 0.4.2's `ledger.sample`): the instructors the school shares sales with,
 * as Earnings' payees, and their rules (`D.SHARE_RULES`), which name the sample's courses. With these in, each of the
 * sample's payments posts through Earnings' own rules as a real one would: the school's sale and VAT lines, and the
 * instructor's share, so O6's monthly check ticks on an install that added the sample too.
 */
export function buildEarningsSample(): { format: string; app: string; addOn: string; tables: SampleTable[] } {
  type R = { course: string; payee: string; percent: number };
  const staffRows = D.STAFF as { id: string; name: string }[];
  const rules = D.SHARE_RULES as R[];
  const payees = [...new Set(rules.map((r) => r.payee))];
  const tax = D.PAYEE_TAX as Record<string, string>;
  return {
    format: "adminium.sample/1",
    app: "learning-platform",
    addOn: "earnings",
    tables: [
      {
        ref: "payees",
        rows: [
          ...payees.map((key) => ({
            "@label": `payee:${key}`,
            name: staffRows.find((x) => x.id === key)?.name ?? key,
            kind: "instructor",
            // "On file (Portugal, self-employed)": the details a payout needs (a sample's own number).
            ...(tax[key]?.startsWith("On file (Portugal") === true ? { tax_country: "PT", tax_number: "PT123456789" } : {}),
          })),
          // Ella, the sample's affiliate, by her link's code: a sale through it writes her referral line (D49).
          { "@label": "payee:ella", name: (D.person("ella") as { name: string }).name, kind: "affiliate", code: ELLA_CODE, tax_country: "DE" },
        ],
      },
      {
        ref: "rules",
        rows: rules.map((r) => ({
          payee_id: { "@ref": `payee:${r.payee}` },
          kind: "sale",
          applies_table: { "@table": "courses" },
          applies_row: { "@ref": `course:${r.course}` },
          percent: r.percent,
          base: "net-less-fee",
        })),
      },
      // Each instructor's staff row linked to their payee: a table of the app's only this file fills, so the link comes
      // with the payees (the app's own sample can name no row of Earnings).
      {
        ref: "staff_payees",
        own: true,
        rows: payees.filter((key) => staffRows.some((x) => x.id === key)).map((key) => ({ staff_id: { "@ref": `staff:${key}` }, payee_id: { "@ref": `payee:${key}` } })),
      },
    ],
  };
}

/**
 * The sample's rows for Forms (S13): one published quiz, "Portuguese A1 check", and the quiz on Portuguese for
 * Newcomers (A1) that hosts it (an assignment of the app's, brought with the form it names). Its key comes in
 * `QUIZ_KEYS_FILE`, by the form's label, and Adminium serves it while both are sample rows.
 */
const QUIZ_LABEL = "form:quiz-a1";
export function buildFormsSample(): { format: string; app: string; addOn: string; weekAnchor: "tue"; tables: SampleTable[] } {
  const en = (v: string) => ({ "en-US": v });
  const definition = {
    v: 1,
    kind: "quiz",
    languages: ["en-US"],
    defaultLanguage: "en-US",
    title: en("Portuguese A1 check"),
    questions: [
      { id: "qthanks", kind: "one", label: en("“Thank you” in Portuguese?"), choices: [{ id: "a", label: en("Obrigado") }, { id: "b", label: en("Por favor") }, { id: "c", label: en("Bom dia") }] },
      { id: "qser", kind: "short", label: en("“Eu ___ de Lisboa” (to be, I am)?") },
      { id: "qnumbers", kind: "several", label: en("Which are numbers?"), choices: [{ id: "um", label: en("um") }, { id: "dois", label: en("dois") }, { id: "casa", label: en("casa") }] },
    ],
    ending: { kind: "words", words: en("Handed in. Your result shows once it is scored.") },
  };
  return {
    format: "adminium.sample/1",
    app: "learning-platform",
    addOn: "forms",
    // Its days count from the same Tuesday as the app's own rows.
    weekAnchor: "tue",
    tables: [
      {
        ref: "forms",
        rows: [
          {
            "@label": QUIZ_LABEL,
            id: "4a7d2c91-3b6e-4f0a-9c58-2e1b7d3f6a40",
            name: "Portuguese A1 check",
            slug: "portuguese-a1-check",
            kind: "quiz",
            state: "live",
            definition,
            settings: {},
            published: { definition, settings: {} },
            published_at: wall("2026-09-01", "09:00"),
            updated_at: wall("2026-09-01", "09:00"),
          },
        ],
      },
      {
        ref: "assignments",
        own: true,
        rows: [
          {
            course_id: ref("course:c1"),
            kind: "quiz",
            title: "Portuguese A1 check",
            form_id: ref(QUIZ_LABEL),
            attempts: 2,
            reveal: "after_hand_in",
            opens_at: wall("2026-09-01", "09:00"),
          },
        ],
      },
    ],
  } as { format: string; app: string; addOn: string; weekAnchor: "tue"; tables: SampleTable[] };
}

/** The sample quiz's answer key (`adminium.quiz-keys/1`), by its form's label. */
export const buildQuizKeys = () => ({
  format: "adminium.quiz-keys/1",
  keys: {
    [QUIZ_LABEL]: {
      v: 1,
      questions: { qthanks: { kind: "one", right: "a" }, qser: { kind: "short", accepted: ["sou"] }, qnumbers: { kind: "several", right: ["um", "dois"] } },
      pass: 60,
    },
  },
});
