/**
 * The catalogue a visitor reads (S1, S2, S3, S18), built from the rows of the
 * public entries (`src/manifest/public.ts`): published courses, offers on sale
 * and the courses they hold, active plans and the courses they open, running
 * programmes and their courses, terms and staff.
 *
 * Both sources hand the same tables to `catalogueOf`: the public source as the
 * entries answer them, the sample source as Adminium would hold them, held to
 * the same filters (`sampleCatalogueRows`). What only the sample can say today
 * (who teaches a course and its lesson count: rows under a published course,
 * LA24) is optional here and drawn only when present.
 */
import { zonedDay } from "../i18n/format.ts";

export type Row = Record<string, unknown>;

/** What a course or an offer is (D12). `mixed` is recorded and live: sold as a service, never as digital content. */
export type CourseKind = "recorded" | "live_online" | "in_person" | "mixed";
/** Whether it holds recorded lessons: a recorded course, or one both recorded and live. */
export const hasRecorded = (kind: CourseKind): boolean => kind === "recorded" || kind === "mixed";

export interface Course {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  level: string | null;
  subject: string | null;
  icon: string | null;
  kind: CourseKind;
  /** Open to everyone, no sign-in (S2c). */
  open: boolean;
  /** Free with a sign-up. */
  freeSignup: boolean;
  /** A membership credit opens it. */
  creditAble: boolean;
  certificate: boolean;
  places: number | null;
  waitingList: boolean;
  /** A free course that opens a module every N days from joining (S5's "one module a week"), or null. */
  dripDays: number | null;
  /** The scale its marks are on, and the pass mark (S11, S14). */
  scale: GradeScale;
  passMark: number | null;
  /** The teachers' names, where the source can say (LA24 on the public source). */
  teachers?: string[];
  /** The number of lessons, where the source can say (LA24). */
  lessons?: number;
}

export interface Offer {
  id: string;
  title: string;
  courseIds: string[];
  bundle: boolean;
  kind: CourseKind;
  price: number;
  /** Paid in parts: the number and each part's price; null when paid at once. */
  parts: { n: number; each: number } | null;
  /** Sold by the seat, to a company (S21): never a learner's own way in. */
  seats: boolean;
  /** D59: the lowest price of the 30 days before a cut, and when the price began (`lib/bundles.ts` `struckThrough`). */
  lowest30: number | null;
  priceSince: string | null;
  /** When its sale begins and ends, or null for no limit: counted in the school's days (`onSaleAt`). */
  from: string | null;
  until: string | null;
}

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  price: number;
  period: "day" | "week" | "month" | "year";
  periodCount: number;
  covers: "all" | "collection" | "credits";
  credits: number | null;
  /** The courses a collection opens (empty for `all` and `credits`). */
  courseIds: string[];
  /** Paying in parts (D36): the course this plan sells in `maxPeriods` parts; such a plan is no plan to pick. */
  partsOf?: string | null;
  /** That course is a recorded one: bought in parts it is digital content, as bought at once. */
  partsRecorded?: boolean;
  maxPeriods?: number | null;
}

export interface YearLevel {
  id: string;
  name: string;
  position: number;
}

export interface Programme {
  id: string;
  title: string;
  /** Terms in a row (an academy) or school years (a school). */
  kind: "track" | "years";
  description: string | null;
  applicationsOn: boolean;
  /** Its courses in order, each with its school year when it has one. */
  courses: { courseId: string; yearLevelId: string | null; position: number }[];
  /** A school's years, in order (`years` programmes). */
  years: YearLevel[];
}

export interface Term {
  id: string;
  name: string;
  schoolYear: string | null;
  startsOn: string | null;
  endsOn: string | null;
}

/** A day or days with no classes (S15's holidays). */
export interface TermBreak {
  id: string;
  termId: string | null;
  name: string;
  kind: "holiday" | "break";
  from: string;
  to: string;
}

export interface Catalogue {
  courses: Course[];
  offers: Offer[];
  plans: Plan[];
  programmes: Programme[];
  terms: Term[];
  breaks: TermBreak[];
}

const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const id = (v: unknown): string => String(v);
/** A money column: a number from the sample, a number or a decimal string from the public entries. */
export const amount = (v: unknown): number => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : 0);
export type GradeScale = "percent" | "twenty" | "letters";
const dec = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const int = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null);
/** A date column as `YYYY-MM-DD`, whatever the source's spelling. */
const dateOf = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const kindOf = (v: unknown): CourseKind => (v === "live_online" || v === "in_person" || v === "mixed" ? v : "recorded");

export interface CatalogueRows {
  courses: Row[];
  offers: Row[];
  offer_courses: Row[];
  membership_plans: Row[];
  plan_courses: Row[];
  programmes: Row[];
  programme_courses: Row[];
  terms: Row[];
  year_levels: Row[];
  term_breaks?: Row[];
}

/** What the sample alone can add to a course card (LA24). */
export type CourseExtras = Map<string, Pick<Course, "teachers" | "lessons">>;

export function catalogueOf(rows: CatalogueRows, extras: CourseExtras = new Map()): Catalogue {
  const courses: Course[] = rows.courses.map((r) => ({
    id: id(r["id"]),
    title: str(r["title"]) ?? "",
    subtitle: str(r["subtitle"]),
    description: str(r["description"]),
    level: str(r["level"]),
    subject: str(r["subject"]),
    icon: str(r["icon"]),
    kind: kindOf(r["kind"]),
    open: r["open"] === true,
    freeSignup: r["free_signup"] === true,
    creditAble: r["credit_able"] === true,
    certificate: r["certificate_on"] === true,
    places: int(r["places"]),
    waitingList: r["waiting_list_on"] === true,
    dripDays: int(r["drip_days"]),
    scale: r["grade_scale"] === "twenty" || r["grade_scale"] === "letters" ? r["grade_scale"] : "percent",
    passMark: dec(r["pass_mark"]),
    ...(extras.get(id(r["id"])) ?? {}),
  }));
  const known = new Set(courses.map((c) => c.id));
  // By the row's own kind: a course both recorded and live is no digital content.
  const recorded = new Set(rows.courses.filter((r) => r["kind"] === "recorded").map((r) => id(r["id"])));
  const heldBy = (links: Row[], key: string) => {
    const out = new Map<string, string[]>();
    for (const l of links) {
      const course = id(l["course_id"]);
      if (!known.has(course)) continue;
      const owner = id(l[key]);
      out.set(owner, [...(out.get(owner) ?? []), course]);
    }
    return out;
  };
  const offerCourses = heldBy(rows.offer_courses, "offer_id");
  const planCourses = heldBy(rows.plan_courses, "plan_id");

  const offers: Offer[] = rows.offers
    .map((r) => {
      const n = int(r["parts"]) ?? 1;
      const each = r["part_price"] === null || r["part_price"] === undefined ? null : amount(r["part_price"]);
      const own = r["course_id"] === null || r["course_id"] === undefined ? [] : [id(r["course_id"])];
      return {
        id: id(r["id"]),
        title: str(r["title"]) ?? "",
        courseIds: [...own, ...(offerCourses.get(id(r["id"])) ?? [])].filter((c) => known.has(c)),
        bundle: r["bundle"] === true,
        kind: kindOf(r["kind"]),
        price: amount(r["price"]),
        parts: n > 1 && each !== null ? { n, each } : null,
        seats: r["seats"] === true,
        lowest30: r["lowest_30d"] === null || r["lowest_30d"] === undefined ? null : amount(r["lowest_30d"]),
        priceSince: str(r["price_since"]),
        from: str(r["on_sale_from"]),
        until: str(r["on_sale_until"]),
      };
    })
    .filter((o) => o.courseIds.length > 0);

  const plans: Plan[] = [...rows.membership_plans]
    .sort((a, b) => (int(a["sort"]) ?? 0) - (int(b["sort"]) ?? 0))
    .map((r) => ({
      id: id(r["id"]),
      name: str(r["name"]) ?? "",
      description: str(r["description"]),
      price: amount(r["price"]),
      period: r["period"] === "day" || r["period"] === "week" || r["period"] === "year" ? r["period"] : "month",
      periodCount: int(r["period_count"]) ?? 1,
      covers: r["covers"] === "collection" || r["covers"] === "credits" ? r["covers"] : "all",
      credits: int(r["credits"]),
      courseIds: planCourses.get(id(r["id"])) ?? [],
      partsOf: r["parts_course_id"] === null || r["parts_course_id"] === undefined ? null : id(r["parts_course_id"]),
      partsRecorded: recorded.has(id(r["parts_course_id"])),
      maxPeriods: int(r["max_periods"]),
    }));

  const progCourses = new Map<string, Programme["courses"]>();
  for (const l of rows.programme_courses) {
    const course = id(l["course_id"]);
    if (!known.has(course)) continue;
    const p = id(l["programme_id"]);
    const yl = l["year_level_id"];
    progCourses.set(p, [...(progCourses.get(p) ?? []), { courseId: course, yearLevelId: yl === null || yl === undefined ? null : id(yl), position: int(l["position"]) ?? 0 }]);
  }
  const programmes: Programme[] = rows.programmes.map((r) => ({
    id: id(r["id"]),
    title: str(r["title"]) ?? "",
    kind: r["kind"] === "years" ? "years" : "track",
    description: str(r["description"]),
    applicationsOn: r["applications_on"] === true,
    courses: [...(progCourses.get(id(r["id"])) ?? [])].sort((a, b) => a.position - b.position),
    years: rows.year_levels
      .filter((y) => id(y["programme_id"]) === id(r["id"]))
      .map((y) => ({ id: id(y["id"]), name: str(y["name"]) ?? "", position: int(y["position"]) ?? 0 }))
      .sort((a, b) => a.position - b.position),
  }));

  const terms: Term[] = rows.terms
    .map((r) => ({ id: id(r["id"]), name: str(r["name"]) ?? "", schoolYear: str(r["school_year"]), startsOn: dateOf(r["starts_on"]), endsOn: dateOf(r["ends_on"]) }))
    .sort((a, b) => (a.startsOn ?? "").localeCompare(b.startsOn ?? ""));

  const breaks: TermBreak[] = (rows.term_breaks ?? [])
    .flatMap((r) => {
      const from = dateOf(r["from_on"]);
      if (from === null) return [];
      return [{ id: id(r["id"]), termId: r["term_id"] === null || r["term_id"] === undefined ? null : id(r["term_id"]), name: str(r["name"]) ?? "", kind: r["kind"] === "holiday" ? ("holiday" as const) : ("break" as const), from, to: dateOf(r["to_on"]) ?? from }];
    })
    .sort((a, b) => a.from.localeCompare(b.from));

  return { courses, offers, plans, programmes, terms, breaks };
}

/**
 * The catalogue as it is sold now: an offer past its last day is gone, and one whose first day has not come stays, with
 * when it starts (`from`), after the ones on sale. Adminium holds a purchase to the same days.
 */
export function onSaleAt(cat: Catalogue, now: string, zone: string): Catalogue {
  const day = (iso: string) => zonedDay(iso, zone);
  const today = day(now);
  const left = cat.offers.filter((o) => o.until === null || today <= day(o.until)).map((o) => (o.from !== null && day(o.from) <= today ? { ...o, from: null } : o));
  return { ...cat, offers: [...left.filter((o) => o.from === null), ...left.filter((o) => o.from !== null).sort((a, b) => a.from!.localeCompare(b.from!))] };
}

/** The offer a learner buys a course by on its own: not a bundle, not seats. */
export const ownOffer = (cat: Catalogue, courseId: string): Offer | undefined => cat.offers.find((o) => !o.bundle && !o.seats && o.courseIds.includes(courseId));

/** How a course is priced on its card (S1): free, an amount (in parts), or "ask the office". */
export type CardPrice = { kind: "free" } | { kind: "price"; price: number; parts: Offer["parts"] } | { kind: "ask" };
export function cardPrice(cat: Catalogue, course: Course): CardPrice {
  if (course.open || course.freeSignup) return { kind: "free" };
  const offer = ownOffer(cat, course.id);
  return offer === undefined ? { kind: "ask" } : { kind: "price", price: offer.price, parts: offer.parts };
}

/**
 * The ways into a course, cheapest first (S2's stack, S18's columns): a plan's
 * credit, a plan's collection or every course, the course on its own, a bundle
 * that holds it. A learner's company seats are S21's, never a way in here.
 */
export type Way =
  | { kind: "credit"; plan: Plan }
  | { kind: "plan"; plan: Plan; courseIds: string[] }
  | { kind: "buy"; offer: Offer }
  | { kind: "bundle"; offer: Offer };

/** A rough monthly figure, only to put recurring ways before one-off ones in the same order the comps draw. */
const monthly = (p: Plan) => p.price / ({ day: 1 / 30, week: 1 / 4, month: 1, year: 12 }[p.period] * p.periodCount);

/** A plan that sells one course in parts (D36): the course's offer in parts, not a plan anyone picks. */
export const partsPlan = (p: Plan) => p.partsOf !== null && p.partsOf !== undefined;
/** The plan that sells a course in so many parts. */
export const partsPlanFor = (cat: Catalogue, courseId: string, parts: number) => cat.plans.find((p) => p.partsOf === courseId && (p.maxPeriods ?? parts) === parts);

/** The ways into a course; a plan in parts only for its own current member (`memberPlanId`), who starts with it. */
export function waysInto(cat: Catalogue, course: Course, memberPlanId: string | null = null): Way[] {
  const plans: Extract<Way, { plan: Plan }>[] = [];
  for (const p of cat.plans) {
    if (partsPlan(p) && p.id !== memberPlanId) continue;
    if (p.covers === "credits" && course.creditAble) plans.push({ kind: "credit", plan: p });
    else if (p.covers === "collection" && p.courseIds.includes(course.id)) plans.push({ kind: "plan", plan: p, courseIds: p.courseIds });
    else if (p.covers === "all" && hasRecorded(course.kind) && !course.open) plans.push({ kind: "plan", plan: p, courseIds: [] });
  }
  plans.sort((a, b) => monthly(a.plan) - monthly(b.plan));
  const once: Way[] = [];
  const own = ownOffer(cat, course.id);
  if (own !== undefined) once.push({ kind: "buy", offer: own });
  for (const o of cat.offers) if (o.bundle && !o.seats && o.courseIds.includes(course.id)) once.push({ kind: "bundle", offer: o });
  once.sort((a, b) => ("offer" in a ? a.offer.price : 0) - ("offer" in b ? b.offer.price : 0));
  return [...plans, ...once];
}

/** The courses a way holds beside this one (a collection's or a bundle's), by title. */
/** Whether a plan opens a course of its own (LA60): every course, or one of its collection. A credit plan opens none. */
export const planOpens = (plan: Plan, courseId: string): boolean => plan.covers === "all" || (plan.covers === "collection" && plan.courseIds.includes(courseId));

export function alsoIn(cat: Catalogue, way: Way, courseId: string): Course[] {
  const ids = way.kind === "bundle" ? way.offer.courseIds : way.kind === "plan" ? way.courseIds : [];
  return ids.filter((c) => c !== courseId).flatMap((c) => cat.courses.filter((x) => x.id === c));
}

/** A school year's course (a `years` programme's): the office places students, so it is on S3, never S1's cards. */
export const isYearCourse = (cat: Catalogue, courseId: string): boolean =>
  cat.programmes.some((p) => p.kind === "years" && p.courses.some((c) => c.courseId === courseId));

/** The courses S1 lists: every published course but a school year's. */
export const listedCourses = (cat: Catalogue): Course[] => cat.courses.filter((c) => !isYearCourse(cat, c.id));

/** The term a day falls in, and its week: "Week 5 of 14" (S7b, S15). */
export function termWeek(cat: Catalogue, day: string): { term: Term; week: number; of: number } | null {
  const term = cat.terms.find((t) => t.startsOn !== null && t.endsOn !== null && t.startsOn <= day && day <= t.endsOn);
  if (term === undefined || term.startsOn === null || term.endsOn === null) return null;
  const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
  return { term, week: Math.floor(days(term.startsOn, day) / 7) + 1, of: Math.ceil((days(term.startsOn, term.endsOn) + 1) / 7) };
}
