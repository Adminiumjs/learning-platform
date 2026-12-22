/**
 * S1 Courses (P1 S1): the school's published courses as cards, a kind filter,
 * language and level, and the search the shell's box shares. Every shape
 * starts here; a signed-in learner sees which courses are theirs.
 */
import { useMemo, useState } from "react";

import { NothingYet } from "../../../components/States.tsx";
import { Btn, Field, Mono } from "../../../components/ui.tsx";
import { hasRecorded, listedCourses, type Catalogue, type Course } from "../../../data/catalogue.ts";
import type { School } from "../../../data/port.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";
import { CourseCard, Fill } from "./parts.tsx";

export type KindFilter = "all" | "recorded" | "live_online" | "in_person" | "mixed" | "free";
const FILTERS: [KindFilter, MessageKey][] = [
  ["all", "courses.all"],
  ["recorded", "kind.recorded"],
  ["live_online", "kind.liveOnline"],
  ["in_person", "kind.inPerson"],
  ["mixed", "kind.mixed"],
  ["free", "price.free"],
];

export interface CourseFilter {
  kind: KindFilter;
  subject: string;
  level: string;
  query: string;
}

/** Whether a course is under a kind's filter: one both recorded and live is under Recorded too. */
const under = (c: Course, kind: KindFilter): boolean => {
  if (kind === "all") return true;
  if (kind === "free") return c.open || c.freeSignup;
  return kind === "recorded" ? hasRecorded(c.kind) : c.kind === kind;
};

/** The courses a filter keeps, in the school's order. */
export function filterCourses(courses: readonly Course[], f: CourseFilter): Course[] {
  const q = f.query.trim().toLowerCase();
  return courses.filter((c) => {
    if (!under(c, f.kind)) return false;
    if (f.subject !== "" && c.subject !== f.subject) return false;
    if (f.level !== "" && c.level !== f.level) return false;
    return q === "" || `${c.title} ${c.subtitle ?? ""}`.toLowerCase().includes(q);
  });
}

const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => v !== null))].sort((a, b) => a.localeCompare(b));

export interface CoursesProps {
  cat: Catalogue;
  school: School;
  /** Course ids the learner holds. */
  held: ReadonlySet<string>;
  query: string;
  onQuery: (q: string) => void;
  onOpen: (courseId: string) => void;
  /** Shown to a signed-in learner who saved something: their Saved page (S17). */
  onSaved?: (() => void) | undefined;
  savedCount?: number;
  /** Start with the language and level panel open (the gallery). */
  panelOpen?: boolean;
}

export default function Courses({ cat, school, held, query, onQuery, onOpen, onSaved, savedCount = 0, panelOpen = false }: CoursesProps) {
  const { t } = useI18n();
  const [kind, setKind] = useState<KindFilter>("all");
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [panel, setPanel] = useState(panelOpen);
  const listed = useMemo(() => listedCourses(cat), [cat]);
  const shown = useMemo(() => filterCourses(listed, { kind, subject, level, query }), [listed, kind, subject, level, query]);
  const subjects = distinct(listed.map((c) => c.subject));
  const levels = distinct(listed.map((c) => c.level));
  // Recorded and live is a filter of its own only where the school has such a course.
  const filters = FILTERS.filter(([k]) => k !== "mixed" || listed.some((c) => c.kind === "mixed"));
  const narrowed = kind !== "all" || subject !== "" || level !== "" || query.trim() !== "";
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="pageh">
        <div className="grow">
          <h1 className="h1">{t("courses.title", { school: school.name })}</h1>
          {school.tagline !== null ? (
            <p className="sub" style={{ marginTop: 4 }}>
              {school.tagline}
            </p>
          ) : null}
        </div>
        {onSaved !== undefined && savedCount > 0 ? (
          <Btn kind="quiet" icon="bookmark" onClick={onSaved}>
            {t("saved.link", { n: savedCount })}
          </Btn>
        ) : null}
      </div>
      <input type="search" className="in phone-only" aria-label={t("shell.search")} placeholder={t("shell.search")} value={query} onChange={(e) => onQuery(e.target.value)} />
      <div className="row wrap" style={{ gap: 8 }} role="group" aria-label={t("courses.filters")}>
        {filters.map(([k, label]) => (
          <button key={k} type="button" className={`btn btn-sm${kind === k ? " btn-p" : ""}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {t(label)}
          </button>
        ))}
        {subjects.length > 1 || levels.length > 1 ? (
          <Btn small icon="filter" aria-expanded={panel} aria-controls="course-more" onClick={() => setPanel((p) => !p)}>
            {t("courses.more")}
          </Btn>
        ) : null}
      </div>
      {panel ? (
        <div id="course-more" className="row wrap" style={{ gap: 12, alignItems: "flex-end" }}>
          <Field id="f-subject" label={t("courses.language")}>
            <select id="f-subject" className="in" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">{t("courses.any")}</option>
              {subjects.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field id="f-level" label={t("courses.level")}>
            <select id="f-level" className="in" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="">{t("courses.any")}</option>
              {levels.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
      ) : null}
      <p className="tiny" aria-live="polite">
        <Fill text={t("courses.count")} parts={{ n: <Mono>{shown.length}</Mono> }} />
      </p>
      {shown.length === 0 ? (
        narrowed ? (
          <NothingYet
            icon="search"
            title={t("courses.noMatch")}
            text={t("courses.noMatchSub")}
            action={
              <Btn
                onClick={() => {
                  setKind("all");
                  setSubject("");
                  setLevel("");
                  onQuery("");
                }}
              >
                {t("courses.clear")}
              </Btn>
            }
          />
        ) : (
          <NothingYet title={t("state.nothingCourses")} text={t("state.nothingCoursesSub")} />
        )
      ) : (
        <div className="courses">
          {shown.map((c) => (
            <CourseCard key={c.id} cat={cat} course={c} school={school} held={held.has(c.id)} onOpen={() => onOpen(c.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
