/**
 * S3 Programmes (P1 S3): an academy's track of terms, with its dates and price
 * and Apply for the next term; a school's years, with no buy button (the
 * family is invoiced each term: ask the office).
 */
import { Btn, Chip, Icon, Mono } from "../../../components/ui.tsx";
import { ownOffer, type Catalogue, type Course, type Programme, type Term } from "../../../data/catalogue.ts";
import type { Application, School } from "../../../data/port.ts";
import { dayOf } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { Fill, KindChip, useMoney } from "./parts.tsx";

export interface ProgrammesProps {
  cat: Catalogue;
  school: School;
  /** `YYYY-MM-DD`: which term is on now, and which is next. */
  today: string;
  /** Signed in: Apply sends; a visitor is taken to sign in first. */
  signedIn: boolean;
  applications: readonly Application[];
  onApply: (programmeId: string, termId: string) => void;
  onOpenCourse: (courseId: string) => void;
  /** An application being sent: its programme, so the button waits. */
  sending?: string | null;
}

/** The terms a track lists: the one on now and the ones after it. */
export const termsFrom = (terms: readonly Term[], today: string): Term[] => terms.filter((t) => t.endsOn === null || t.endsOn >= today);

function Track({ p, cat, school, today, applications, onApply, onOpenCourse, sending }: Omit<ProgrammesProps, "cat"> & { p: Programme; cat: Catalogue }) {
  const { t, locale } = useI18n();
  const m = useMoney(school);
  const courses = p.courses.flatMap((pc) => cat.courses.filter((c) => c.id === pc.courseId));
  const first: Course | undefined = courses[0];
  const offer = first === undefined ? undefined : ownOffer(cat, first.id);
  const terms = termsFrom(cat.terms, today).slice(0, 3);
  const current = terms.find((x) => x.startsOn !== null && x.startsOn <= today);
  const next = terms.find((x) => x.startsOn !== null && x.startsOn > today);
  const applied = next !== undefined && applications.some((a) => a.programmeId === p.id && a.termId === next.id);
  const priceOf = (term: Term) => {
    if (term === current && offer !== undefined)
      return (
        <>
          <Mono>{m(offer.price)}</Mono>
          {offer.parts !== null ? (
            <>
              {" "}
              <Fill text={t("price.parts")} parts={{ n: <Mono>{offer.parts.n}</Mono>, each: <Mono>{m(offer.parts.each)}</Mono> }} />
            </>
          ) : null}
        </>
      );
    return p.applicationsOn && term === next ? t("programme.applicationsOpen") : "—";
  };
  return (
    <section className="card pad col" aria-labelledby={`p-${p.id}`}>
      <div className="row wrap" style={{ gap: 6 }}>
        <Chip tone="t-acc" icon="layers">
          {t("programme.track")}
        </Chip>
        {first !== undefined ? <KindChip course={first} /> : null}
      </div>
      <h2 className="h2" id={`p-${p.id}`}>
        {p.title}
      </h2>
      {p.description !== null ? <p className="sub">{p.description}</p> : null}
      {terms.length > 0 ? (
        <div className="tbl-box" tabIndex={0} role="region" aria-label={t("programme.terms")}>
          <table className="tbl" aria-label={t("programme.terms")}>
            <thead>
              <tr>
                <th scope="col">{t("programme.term")}</th>
                <th scope="col">{t("programme.dates")}</th>
                <th scope="col">{t("compare.price")}</th>
              </tr>
            </thead>
            <tbody>
              {terms.map((term) => (
                <tr key={term.id}>
                  <td dir="auto">
                    <b>{term.name}</b>
                  </td>
                  <td>{term.startsOn !== null && term.endsOn !== null ? <Mono>{`${dayOf(locale, term.startsOn)} – ${dayOf(locale, term.endsOn)}`}</Mono> : "—"}</td>
                  <td dir="auto">{priceOf(term)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="row wrap">
        {p.applicationsOn && next !== undefined ? (
          applied ? (
            <Chip tone="t-pos" icon="check">
              {t("programme.applied", { term: next.name })}
            </Chip>
          ) : (
            <Btn kind="primary" disabled={sending === p.id} onClick={() => onApply(p.id, next.id)}>
              {t("programme.apply", { term: next.name })}
            </Btn>
          )
        ) : null}
        {first !== undefined ? <Btn onClick={() => onOpenCourse(first.id)}>{t("programme.seeCourse")}</Btn> : null}
      </div>
    </section>
  );
}

function Years({ p, cat, school }: { p: Programme; cat: Catalogue; school: School }) {
  const { t } = useI18n();
  const first = p.courses.flatMap((pc) => cat.courses.filter((c) => c.id === pc.courseId))[0];
  const courseOf = (yearId: string) => {
    const pc = p.courses.find((c) => c.yearLevelId === yearId);
    return pc === undefined ? undefined : cat.courses.find((c) => c.id === pc.courseId);
  };
  return (
    <section className="card pad col" aria-labelledby={`p-${p.id}`}>
      <div className="row wrap" style={{ gap: 6 }}>
        <Chip tone="t-acc" icon="school">
          {t("programme.years")}
        </Chip>
        {first !== undefined ? <KindChip course={first} /> : null}
      </div>
      <h2 className="h2" id={`p-${p.id}`}>
        {p.title}
      </h2>
      {p.description !== null ? <p className="sub">{p.description}</p> : null}
      {p.years.length > 0 ? (
        <div className="years">
          {p.years.map((y) => {
            const c = courseOf(y.id);
            return (
              <div key={y.id} className="card pad-s">
                <b>{y.name}</b>
                {c !== undefined ? <p className="tiny">{c.title}</p> : null}
              </div>
            );
          })}
        </div>
      ) : null}
      <p className="tiny">{t("programme.yearsFees")}</p>
      {school.email !== null ? (
        <div className="row">
          <a className="btn" href={`mailto:${school.email}`}>
            <Icon name="mail" size={16} />
            <span>{t("programme.askOffice")}</span>
          </a>
        </div>
      ) : null}
    </section>
  );
}

export default function Programmes(props: ProgrammesProps) {
  const { t } = useI18n();
  const { cat } = props;
  return (
    <div className="col" style={{ gap: 18 }}>
      <h1 className="h1">{t("nav.programmes")}</h1>
      {cat.programmes.length === 0 ? <p className="sub">{t("programme.none")}</p> : null}
      {cat.programmes.map((p) => (p.kind === "years" ? <Years key={p.id} p={p} cat={cat} school={props.school} /> : <Track key={p.id} {...props} p={p} />))}
    </div>
  );
}
