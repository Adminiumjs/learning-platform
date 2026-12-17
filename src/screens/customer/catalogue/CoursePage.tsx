/**
 * S2 Course page (P1 S2, S2b, S2c): what a course is, its outline, and the ways
 * into it cheapest first; to a signed-in learner, what they already hold. An
 * open course (S2c) starts without a sign-in.
 *
 * The outline is a published course's children, which the public entries can't
 * hand a visitor yet (LA24): on a connected build the page draws without it.
 * The ways' buttons, and an open course's start, lead to S5 and S8 (slices 2
 * and 4): until those screens exist they are not drawn.
 */
import { Avatar, Btn, Chip, Icon, IconBtn, Mono, Note } from "../../../components/ui.tsx";
import { MdBlocks, mdSections } from "../../../components/Md.tsx";
import { waysInto, type Catalogue, type Course } from "../../../data/catalogue.ts";
import type { Holding, OutlineModule, School } from "../../../data/port.ts";
import { dayOf } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { Async } from "../../../state/useAsync.ts";
import { Cover, Fill, heldWords, KindChip, soldBy, useMoney, wayPrice, wayWords } from "./parts.tsx";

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
  /** A way's button: S5 (slice 2). Not drawn until then. */
  onChoose?: ((wayIndex: number) => void) | undefined;
  /** An open course's "Start now": S8 (slice 4). */
  onStart?: (() => void) | undefined;
  /** The way the stack marks as picked (the gallery draws the comp's). */
  picked?: number;
}

function Outline({ modules, holding }: { modules: OutlineModule[]; holding: Holding | undefined }) {
  const { t, locale } = useI18n();
  const now = new Date().toISOString();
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

export default function CoursePage({ cat, school, course, signedIn, holding, saved, outline, onSave, onCompare, onChoose, onStart, picked }: CoursePageProps) {
  const { t } = useI18n();
  const m = useMoney(school);
  const ways = waysInto(cat, course);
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
          <Outline modules={outline.value} holding={holding} />
        </section>
      ) : null}
    </div>
  );

  const stack =
    holding !== undefined || ways.length === 0 ? null : (
      <section className="card pad col sticky" aria-labelledby="ways-h" style={{ gap: 10 }}>
        <h2 className="h3" id="ways-h">
          {t(signedIn ? "way.forYou" : "way.cheapest")}
        </h2>
        {ways.map((w, i) => {
          const words = wayWords(t, cat, course, w, school);
          return (
            <div key={i} className={`way${picked === i ? " on" : ""}`}>
              <Icon name={words.icon} size={18} style={{ color: "var(--accent)", marginTop: 2 }} />
              <div className="grow">
                <b>{words.title}</b>
                <p className="tiny">{words.cond}</p>
              </div>
              <div className="end">
                <b>{wayPrice(t, m, w)}</b>
                {w.kind === "buy" && w.offer.parts !== null ? (
                  <span className="tiny">
                    <Fill text={t("price.parts")} parts={{ n: <Mono>{w.offer.parts.n}</Mono>, each: <Mono>{m(w.offer.parts.each)}</Mono> }} />
                  </span>
                ) : null}
                {onChoose !== undefined ? (
                  <Btn small kind={picked === i ? "primary" : "plain"} onClick={() => onChoose(i)}>
                    {t(w.kind === "buy" ? "way.buy" : "way.choose")}
                  </Btn>
                ) : null}
              </div>
            </div>
          );
        })}
        {ways.length > 1 ? (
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
