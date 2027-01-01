/**
 * The catalogue's shared parts (P1 B): the kind chip, the cover, a course's
 * card, a price, a way into a course, and words with figures inside them.
 * One to one with the comps' `kindChip`, `cover`, `courseCard` and `way`.
 */
import { Fragment, type ReactNode } from "react";

import { courseIcon, type IconName } from "../../../components/icons.ts";
import { Chip, Icon, Mono } from "../../../components/ui.tsx";
import { alsoIn, cardPrice, type Catalogue, type Course, type CourseKind, type Plan, type Way } from "../../../data/catalogue.ts";
import type { Holding, School } from "../../../data/port.ts";
import { money, yearsOf } from "../../../i18n/format.ts";
import { useI18n, type T } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";

/** A sentence with parts drawn in it: `{n}` holes filled with nodes (figures in mono, links). */
export function Fill({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  const pieces = text.split(/\{(\w+)\}/g);
  return (
    <>
      {pieces.map((p, i) => (
        <Fragment key={i}>{i % 2 === 1 ? (p in parts ? parts[p] : `{${p}}`) : p}</Fragment>
      ))}
    </>
  );
}

const KIND: Record<CourseKind | "open", { key: MessageKey; tone: "t-n" | "t-pos" | "t-info" | "t-acc"; icon: IconName }> = {
  recorded: { key: "kind.recorded", tone: "t-n", icon: "circle-play" },
  open: { key: "kind.open", tone: "t-pos", icon: "lock-open" },
  live_online: { key: "kind.liveOnline", tone: "t-info", icon: "video" },
  in_person: { key: "kind.inPerson", tone: "t-acc", icon: "map-pin" },
  mixed: { key: "kind.mixed", tone: "t-info", icon: "layers" },
};

export function KindChip({ course }: { course: Pick<Course, "kind" | "open"> }) {
  const { t } = useI18n();
  const k = KIND[course.open ? "open" : course.kind];
  return (
    <Chip tone={k.tone} icon={k.icon}>
      {t(k.key)}
    </Chip>
  );
}

export const kindLabel = (t: T, course: Pick<Course, "kind" | "open">): string => t(KIND[course.open ? "open" : course.kind].key);

export function Cover({ course, height = 112, size = 40, solo = false }: { course: Course; height?: number; size?: number; solo?: boolean }) {
  return (
    <div className={`cover${solo ? " solo" : ""}`} style={{ height }} aria-hidden="true">
      <Icon name={courseIcon(course.icon)} size={size} />
      {course.level !== null ? <span className="chip t-n">{course.level}</span> : null}
    </div>
  );
}

/** "€59.00". */
export const useMoney = (school: School) => {
  const { locale } = useI18n();
  return (amount: number) => money(locale, school.currency, amount);
};

export function Price({ cat, course, school }: { cat: Catalogue; course: Course; school: School }) {
  const { t } = useI18n();
  const m = useMoney(school);
  const p = cardPrice(cat, course);
  if (p.kind === "free") return <p style={{ fontWeight: 800 }}>{t("price.free")}</p>;
  if (p.kind === "ask") return <p style={{ fontWeight: 800 }}>{t("price.ask")}</p>;
  return (
    <p style={{ fontWeight: 800 }}>
      <Mono>{m(p.price)}</Mono>
      {p.parts !== null ? (
        <>
          {" "}
          <span className="tiny">
            <Fill text={t("price.parts")} parts={{ n: <Mono>{p.parts.n}</Mono>, each: <Mono>{m(p.parts.each)}</Mono> }} />
          </span>
        </>
      ) : null}
    </p>
  );
}

/** Who teaches and how many lessons, where the source can say (LA24). */
export function byline(t: T, course: Course): ReactNode {
  const parts: ReactNode[] = [];
  if (course.teachers !== undefined && course.teachers.length > 0) parts.push(course.teachers.join(t("course.and")));
  if (course.lessons !== undefined) parts.push(<Fill key="l" text={t("course.lessons")} parts={{ n: <Mono>{course.lessons}</Mono> }} />);
  return parts.length === 0 ? null : parts.map((p, i) => <Fragment key={i}>{i > 0 ? " · " : null}{p}</Fragment>);
}

export function CourseCard({ cat, course, school, held, onOpen }: { cat: Catalogue; course: Course; school: School; held: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  const by = byline(t, course);
  return (
    <article className="card card-lg course-card">
      <Cover course={course} />
      <div className="body">
        <div className="row wrap" style={{ gap: 6 }}>
          <KindChip course={course} />
          {held ? (
            <Chip tone="t-pos" icon="check">
              {t("course.yours")}
            </Chip>
          ) : null}
        </div>
        <h3 className="h3">
          <a
            href={`courses/${encodeURIComponent(course.id)}`}
            onClick={(e) => {
              e.preventDefault();
              onOpen();
            }}
          >
            {course.title}
          </a>
        </h3>
        {by !== null ? <p className="tiny">{by}</p> : course.subtitle !== null ? <p className="tiny">{course.subtitle}</p> : null}
        <Price cat={cat} course={course} school={school} />
      </div>
    </article>
  );
}

/** "Every 2 months", whole in each language (a plural is never built from a unit word). */
export const EVERY: Record<Plan["period"], MessageKey> = { day: "period.everyDays", week: "period.everyWeeks", month: "period.everyMonths", year: "period.everyYears" };

/** "/month", or "every 2 months". */
export function per(t: T, plan: Plan): string {
  const key: Record<Plan["period"], MessageKey> = { day: "price.perDay", week: "price.perWeek", month: "price.perMonth", year: "price.perYear" };
  return plan.periodCount === 1 ? t(key[plan.period]) : ` ${t(EVERY[plan.period], { n: plan.periodCount })}`;
}

const list = (t: T, courses: Course[]) => courses.map((c) => c.title).join(t("course.and"));

/** What a way is called and says, in S2's stack and S18's columns. */
export function wayWords(t: T, locale: string, cat: Catalogue, course: Course, way: Way, school: School): { title: string; compareTitle: string; cond: string; icon: IconName; gets: string; howLong: string; ifStop: string } {
  const others = alsoIn(cat, way, course.id);
  const years = yearsOf(locale, school.keepYears);
  switch (way.kind) {
    case "credit":
      return {
        title: t("way.creditTitle", { plan: way.plan.name }),
        compareTitle: t("way.creditCompare", { plan: way.plan.name }),
        cond: t("way.creditCond", { n: way.plan.credits ?? 1 }),
        icon: "circle-check",
        gets: t("way.getsThis"),
        howLong: t("way.whileMember"),
        ifStop: t("way.stopCloses"),
      };
    case "plan":
      return {
        title: way.plan.name,
        compareTitle: way.plan.name,
        cond: way.courseIds.length === 0 ? t("way.allCond") : others.length === 0 ? t("way.planOnlyCond") : t("way.planCond", { others: list(t, others) }),
        icon: "repeat",
        gets: way.courseIds.length === 0 ? t("way.getsAll") : others.length === 0 ? t("way.getsThis") : t("way.getsWith", { others: list(t, others) }),
        howLong: t("way.whileMember"),
        ifStop: others.length === 0 && way.courseIds.length > 0 ? t("way.stopCloses") : others.length === 1 ? t("way.stopBoth") : t("way.stopAll"),
      };
    case "buy":
      return {
        title: t("way.buyTitle"),
        compareTitle: t("way.buyTitle"),
        cond: t("way.buyCond", { school: school.name, years }),
        icon: "badge-check",
        gets: t("way.getsThis"),
        howLong: t("way.whileOffered", { school: school.name, years }),
        ifStop: t("way.stopNothing"),
      };
    case "bundle":
      return {
        title: t("way.bundleTitle", { title: way.offer.title }),
        compareTitle: t("way.bundleTitle", { title: way.offer.title }),
        cond: others.length === 1 ? t("way.bundleCondOne", { others: list(t, others), years }) : t("way.bundleCond", { others: list(t, others), years }),
        icon: "layers",
        gets: t("way.getsWith", { others: list(t, others) }),
        howLong: t("way.whileOffered", { school: school.name, years }),
        ifStop: t("way.stopNothing"),
      };
  }
}

/** The price a way shows: "€12.00/month", "€59.00" (or "once" on S18). */
export function wayPrice(t: T, m: (n: number) => string, way: Way, once = false): ReactNode {
  // One unit, isolated: "€12.00/month" never splits around the page's direction.
  if (way.kind === "credit" || way.kind === "plan")
    return (
      <bdi>
        <Mono>{m(way.plan.price)}</Mono>
        {per(t, way.plan)}
      </bdi>
    );
  return (
    <bdi>
      <Mono>{m(way.offer.price)}</Mono>
      {once ? ` ${t("price.once")}` : null}
    </bdi>
  );
}

/** "You have Business English Emails through a membership credit, while your membership is current." */
export function heldWords(t: T, course: Course, h: Holding): ReactNode {
  const key: Record<Holding["way"], MessageKey> = {
    free: "held.free",
    paid: "held.paid",
    parts: "held.parts",
    bundle: "held.bundle",
    membership: "held.membership",
    credit: "held.credit",
    programme: "held.enrolled",
    seat: "held.seat",
    office: "held.enrolled",
    import: "held.enrolled",
  };
  return (
    <>
      <b>{t(key[h.way], { course: course.title })}</b>
      {h.lessonsDone !== null && h.lessonsOf !== null && h.lessonsOf > 0 ? (
        <>
          {" "}
          <Fill text={t("held.progress")} parts={{ done: <Mono>{h.lessonsDone}</Mono>, of: <Mono>{h.lessonsOf}</Mono> }} />
        </>
      ) : null}
    </>
  );
}

/** The small print under a price (S2, S18). */
/** A letter to the school about a course it cannot sell on the page, or null where the school gives no address. */
export const askHref = (t: T, school: School, course: string): string | null => (school.email === null ? null : `mailto:${encodeURIComponent(school.email).replace(/%40/g, "@")}?subject=${encodeURIComponent(t("way.askSubject", { course }))}`);

/** Why there is no Buy, and whom to write to. */
export function askLine(t: T, school: School): ReactNode {
  return school.email === null ? t("way.askPlain", { school: school.name }) : <Fill text={t("way.askMail", { school: school.name })} parts={{ email: <Mono>{school.email}</Mono> }} />;
}

export function soldBy(t: T, school: School): string {
  const sold = t("price.soldBy", { school: school.name });
  return school.vatRate !== null && school.pricesIncludeVat ? `${sold} ${t("price.vat", { rate: school.vatRate })}` : sold;
}
