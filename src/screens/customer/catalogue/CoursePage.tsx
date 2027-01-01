/**
 * S2 Course page (P1 S2, S2b, S2c): what a course is, its outline, and the ways
 * into it cheapest first; to a signed-in learner, what they already hold. An
 * open course (S2c) starts without a sign-in.
 *
 * The outline is a published course's children, which the public entries can't
 * hand a visitor yet (LA24): on a connected build the page draws without it.
 * A way's button leads to S5 (one way) or S4 (a plan); a way whose door waits
 * on this build (`can`) draws no button. An open course's start leads to S8
 * (slice 4): until that screen exists it is not drawn.
 */
import { Avatar, Btn, Chip, Icon, IconBtn, LinkBtn, Mono, Note } from "../../../components/ui.tsx";
import { MdBlocks, mdSections } from "../../../components/Md.tsx";
import { planOpens, waysInto, type Catalogue, type Course, type Offer } from "../../../data/catalogue.ts";
import type { Holding, MyMembership, OutlineModule, Places, School } from "../../../data/port.ts";
import { dayOf, zonedDay } from "../../../i18n/format.ts";
import type { EnrolWay } from "../enrol/route.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { struckThrough } from "../../../lib/bundles.ts";
import type { Async } from "../../../state/useAsync.ts";
import { askHref, askLine, Cover, Fill, heldWords, KindChip, soldBy, useMoney, wayPrice, wayWords } from "./parts.tsx";

export interface CoursePageProps {
  cat: Catalogue;
  school: School;
  course: Course;
  /** Signed in: the stack reads "Ways in for you" and the save button shows. */
  signedIn: boolean;
  holding: Holding | undefined;
  saved: boolean;
  outline: Async<OutlineModule[]>;
  onSave: (on: boolean) => void;
  onCompare: () => void;
  /** The learner's current membership: the credit way reads "Use 1 of your N credits" (S2b). */
  member?: MyMembership | undefined;
  /** Whether the course's class is full, where the source can say (LA24): the waiting list replaces the ways. */
  places?: Places | null;
  /** Which of S5's ways this build serves (`SCREEN_PARTS.enrol`): a way it doesn't draws no button. */
  can?: { checkout: boolean; /** No payments taken here: "Ask the school" in Buy's place. */ ask?: boolean; free: boolean; credit: boolean; membership?: boolean; waiting: boolean };
  /** A way's button: S5 with that way. */
  onEnrol?: ((way: EnrolWay) => void) | undefined;
  /** A plan's button: S4. */
  onPlan?: ((planId: string) => void) | undefined;
  /** An open course's "Start now": S8 (slice 4). */
  onStart?: (() => void) | undefined;
  /** The moment the outline's locks count from (ISO): the source's clock. */
  now?: string;
  /** The way the stack marks as picked (the gallery draws the comp's). */
  picked?: number;
}

function Outline({ modules, holding, now }: { modules: OutlineModule[]; holding: Holding | undefined; now: string }) {
  const { t, locale } = useI18n();
  return (
    <ol className="outline">
      {modules.map((m, i) => {
        const opens = m.lessons.find((l) => l.opensAt !== null && l.opensAt > now)?.opensAt ?? null;
        const locked = opens !== null && m.lessons.every((l) => l.opensAt !== null && l.opensAt > now);
        return (
          <li key={m.id}>
            <Icon name={locked ? "lock" : holding !== undefined ? "circle-check" : "circle-play"} size={17} style={{ color: locked ? "var(--fg-subtle)" : "var(--accent)" }} />
            <span className="grow" style={{ fontWeight: 600 }}>
              <Mono>{i + 1}</Mono> · {m.title}
            </span>
            <span className="tiny">
              {locked ? (
                <Fill text={t("state.opens")} parts={{ when: <Mono>{dayOf(locale, opens)}</Mono> }} />
              ) : (
                <Fill text={t("course.lessons")} parts={{ n: <Mono>{m.lessons.length}</Mono> }} />
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** What a way's button does: a screen of the school's, or a letter to it. */
type Act = { label: string } & ({ go: () => void } | { href: string });

const NONE = { checkout: false, free: false, credit: false, waiting: false };

export default function CoursePage({ cat, school, course, signedIn, holding, saved, outline, onSave, onCompare, member, places = null, can = NONE, onEnrol, onPlan, onStart, picked, now = new Date().toISOString() }: CoursePageProps) {
  const { t, locale } = useI18n();
  const m = useMoney(school);
  const ways = waysInto(cat, course, member?.current === true ? member.planId : null);
  const sections = mdSections(course.description);
  const free = course.open || course.freeSignup;

  const head = (
    <>
      <div className="row wrap" style={{ gap: 6 }}>
        <KindChip course={course} />
        {free ? (
          <Chip tone="t-pos">{t("price.free")}</Chip>
        ) : null}
        {course.level !== null ? <Chip>{course.level}</Chip> : null}
        {course.subject !== null ? <Chip>{course.subject}</Chip> : null}
      </div>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <h1 className="h1 grow">{course.title}</h1>
        {signedIn ? <IconBtn icon="bookmark" kind="quiet" label={t(saved ? "saved.remove" : "saved.add")} aria-pressed={saved} onClick={() => onSave(!saved)} /> : null}
      </div>
      {course.subtitle !== null ? <p className="sub">{course.subtitle}</p> : null}
    </>
  );

  // S2c: an open course starts with no sign-in.
  if (course.open) {
    return (
      <div className="narrow col" style={{ gap: 14 }}>
        <Cover course={course} height={140} size={48} solo />
        {head}
        {onStart !== undefined ? (
          <Btn kind="primary" icon="circle-play" onClick={onStart}>
            {t("course.startOpen")}
          </Btn>
        ) : null}
        <p className="tiny">{t("course.openKept")}</p>
      </div>
    );
  }

  const teachers = course.teachers ?? [];
  const main = (
    <div className="col" style={{ gap: 14 }}>
      {head}
      {teachers.map((name) => (
        <div key={name} className="row">
          <Avatar name={name} size={36} />
          <span>
            <b>{name}</b>
            <br />
            <span className="tiny">{t("course.teacher")}</span>
          </span>
        </div>
      ))}
      {holding !== undefined ? (
        <Note tone="t-acc" icon={holding.way === "credit" ? "ticket" : "badge-check"}>
          {heldWords(t, course, holding)}
        </Note>
      ) : null}
      {sections.map((s, i) => (
        <section key={i} className="card pad col">
          {s.title !== null ? <h2 className="h3">{s.title}</h2> : null}
          <MdBlocks section={s} />
        </section>
      ))}
      {outline.status === "ready" && outline.value.length > 0 ? (
        <section className="card pad col">
          <h2 className="h3">{t("course.outline")}</h2>
          <Outline modules={outline.value} holding={holding} now={now} />
        </section>
      ) : null}
    </div>
  );

  // D59: a cut price shows the lowest of the 30 days before, struck through, for those 30 days.
  const wasOf = (o: Offer) => struckThrough({ price: o.price, lowest30: o.lowest30, since: o.priceSince }, now);
  // A way's button: what it leads to on this build, or nothing.
  const ask = can.ask === true ? askHref(t, school, course.title) : null;
  const action = (w: (typeof ways)[number]): Act | null => {
    if (w.kind === "buy" || w.kind === "bundle") {
      if (w.offer.from !== null) return null;
      if (can.ask === true) return ask === null ? null : { label: t("way.ask"), href: ask };
      return can.checkout && onEnrol !== undefined ? { label: t(w.kind === "buy" ? "way.buy" : "way.choose"), go: () => onEnrol({ kind: "offer", offerId: w.offer.id }) } : null;
    }
    if (w.kind === "credit" && member?.planId === w.plan.id) {
      const left = member.creditsLeft;
      return left !== null && left > 0 && can.credit && onEnrol !== undefined ? { label: t("way.useCredit"), go: () => onEnrol({ kind: "credit" }) } : null;
    }
    // A member of the plan that opens it (LA60) starts the course with their membership.
    if (w.kind === "plan" && member?.current === true && member.planId === w.plan.id && planOpens(w.plan, course.id)) {
      return can.membership === true && onEnrol !== undefined ? { label: t("way.start"), go: () => onEnrol({ kind: "membership" }) } : null;
    }
    return onPlan !== undefined ? { label: t("way.choose"), go: () => onPlan(w.plan.id) } : null;
  };
  const full = places?.full === true && course.waitingList;
  const box = (key: string | number, on: boolean, icon: Parameters<typeof Icon>[0]["name"], title: React.ReactNode, cond: React.ReactNode, price: React.ReactNode, act: Act | null, extra: React.ReactNode = null) => (
    <div key={key} className={`way${on ? " on" : ""}`}>
      <Icon name={icon} size={18} style={{ color: "var(--accent)", marginTop: 2 }} />
      <div className="grow">
        <b>{title}</b>
        <p className="tiny">{cond}</p>
      </div>
      <div className="end">
        <b>{price}</b>
        {extra}
        {act !== null && "href" in act ? (
          <LinkBtn small kind={on ? "primary" : "plain"} href={act.href}>
            {act.label}
          </LinkBtn>
        ) : act !== null ? (
          <Btn small kind={on ? "primary" : "plain"} onClick={act.go}>
            {act.label}
          </Btn>
        ) : null}
      </div>
    </div>
  );
  const stackBody = full ? (
    <>
      <Note tone="t-n" icon="users-round">
        {places.mine ? t("enrol.onList") : t("enrol.full")}
      </Note>
      {!places.mine && can.waiting && onEnrol !== undefined ? (
        <Btn kind="primary" onClick={() => onEnrol({ kind: "wait" })}>
          {t("enrol.joinList")}
        </Btn>
      ) : null}
      {places.waiting > 0 ? (
        <p className="tiny">
          <Fill text={t("enrol.waiting")} parts={{ n: <Mono>{places.waiting}</Mono> }} />
        </p>
      ) : null}
    </>
  ) : course.freeSignup ? (
    box(
      "free",
      true,
      "circle-check",
      t("way.freeTitle"),
      course.dripDays === 7 ? t("enrol.freeWeekly") : course.dripDays !== null ? t("enrol.freeDrip", { n: course.dripDays }) : t("enrol.free"),
      t("price.free"),
      can.free && onEnrol !== undefined ? { label: t("enrol.joinFree"), go: () => onEnrol({ kind: "free" }) } : null,
    )
  ) : (
    ways.map((w, i) => {
      const words = wayWords(t, locale, cat, course, w, school);
      const mineCredit = w.kind === "credit" && member?.planId === w.plan.id && member.creditsLeft !== null;
      if (mineCredit) {
        const left = member.creditsLeft ?? 0;
        return box(
          i,
          picked === i,
          "ticket",
          left > 0 ? t("way.useOf", { n: left }) : t("way.noCredits"),
          member.paidThrough !== null ? (
            <Fill text={t("way.creditUntil", { plan: w.plan.name })} parts={{ until: <Mono>{dayOf(locale, member.paidThrough)}</Mono> }} />
          ) : (
            w.plan.name
          ),
          t("way.oneCredit"),
          action(w),
        );
      }
      return box(
        i,
        picked === i,
        words.icon,
        words.title,
        words.cond,
        wayPrice(t, m, w),
        action(w),
        <>
          {(w.kind === "buy" || w.kind === "bundle") && wasOf(w.offer) !== null ? (
            <span className="tiny">
              {t("price.lowest30")} <s><Mono>{m(wasOf(w.offer)!)}</Mono></s>
            </span>
          ) : null}
          {(w.kind === "buy" || w.kind === "bundle") && w.offer.from !== null ? (
            <span className="tiny">
              <Fill text={t("way.onSaleFrom")} parts={{ day: <Mono>{dayOf(locale, zonedDay(w.offer.from, school.zone))}</Mono> }} />
            </span>
          ) : null}
          {w.kind === "buy" && w.offer.parts !== null ? (
            <span className="tiny">
              <Fill text={t("price.parts")} parts={{ n: <Mono>{w.offer.parts.n}</Mono>, each: <Mono>{m(w.offer.parts.each)}</Mono> }} />
            </span>
          ) : null}
        </>,
      );
    })
  );
  const stack =
    holding !== undefined || (ways.length === 0 && !course.freeSignup && !full) ? null : (
      <section className="card pad col sticky" aria-labelledby="ways-h" style={{ gap: 10 }}>
        <h2 className="h3" id="ways-h">
          {t(full ? "way.full" : signedIn ? "way.forYou" : "way.cheapest")}
        </h2>
        {stackBody}
        {!full && ways.length > 1 ? (
          <a
            href={`compare/${encodeURIComponent(course.id)}`}
            className="row"
            style={{ gap: 6, fontSize: 13 }}
            onClick={(e) => {
              e.preventDefault();
              onCompare();
            }}
          >
            <Icon name="list" size={14} />
            {t("way.compare")}
          </a>
        ) : null}
        {can.ask === true && !full && ways.some((w) => (w.kind === "buy" || w.kind === "bundle") && w.offer.from === null) ? (
          <Note tone="t-n" icon="info">
            {askLine(t, school)}
          </Note>
        ) : null}
        <p className="tiny">{soldBy(t, school)}</p>
      </section>
    );

  return (
    <div className="course-page">
      {main}
      {stack !== null ? <aside>{stack}</aside> : null}
    </div>
  );
}
