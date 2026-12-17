/**
 * S17 Saved (P1 S17): the courses a learner saved, newest first, each with
 * where it stands (start any time, a waiting list, the next term) and a way to
 * remove it. Unsaving keeps the row and clears it (`access.ts`).
 */
import { NothingYet } from "../../../components/States.tsx";
import { courseIcon } from "../../../components/icons.ts";
import { Btn, Icon, IconBtn, Mono } from "../../../components/ui.tsx";
import type { Catalogue, Course } from "../../../data/catalogue.ts";
import { dayOf } from "../../../i18n/format.ts";
import { useI18n, type T } from "../../../i18n/index.tsx";
import { Fill, kindLabel } from "./parts.tsx";
import { termsFrom } from "./Programmes.tsx";

/** Where a saved course stands, in a line. */
export function standing(t: T, locale: string, cat: Catalogue, course: Course, today: string): React.ReactNode {
  if (course.kind === "recorded") return t("saved.anyTime", { kind: kindLabel(t, course) });
  const inTrack = cat.programmes.some((p) => p.kind === "track" && p.courses.some((c) => c.courseId === course.id));
  const next = inTrack ? termsFrom(cat.terms, today).find((x) => x.startsOn !== null && x.startsOn > today) : undefined;
  if (next?.startsOn != null) return <Fill text={t("saved.nextTerm")} parts={{ term: next.name, when: <Mono>{dayOf(locale, next.startsOn)}</Mono> }} />;
  if (course.waitingList) return t("saved.waitingList", { kind: kindLabel(t, course) });
  return kindLabel(t, course);
}

export interface SavedProps {
  cat: Catalogue;
  saved: readonly string[];
  today: string;
  onOpen: (courseId: string) => void;
  onRemove: (courseId: string) => void;
  onCourses: () => void;
}

export default function Saved({ cat, saved, today, onOpen, onRemove, onCourses }: SavedProps) {
  const { t, locale } = useI18n();
  const courses = saved.flatMap((id) => cat.courses.filter((c) => c.id === id));
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("saved.title")}</h1>
      {courses.length === 0 ? (
        <NothingYet icon="bookmark" title={t("saved.none")} text={t("saved.noneSub")} action={<Btn onClick={onCourses}>{t("saved.seeCourses")}</Btn>} />
      ) : (
        <ul className="col" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {courses.map((c) => (
            <li key={c.id} className="card pad-s row">
              <Icon name={courseIcon(c.icon)} size={20} style={{ color: "var(--accent)" }} />
              <div className="grow">
                <a
                  href={`courses/${encodeURIComponent(c.id)}`}
                  style={{ color: "var(--fg)", fontWeight: 700 }}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpen(c.id);
                  }}
                >
                  {c.title}
                </a>
                <p className="tiny">{standing(t, locale, cat, c, today)}</p>
              </div>
              <IconBtn icon="bookmark" kind="quiet" label={t("saved.removeNamed", { course: c.title })} onClick={() => onRemove(c.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
