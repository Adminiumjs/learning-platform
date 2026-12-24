/**
 * S18 Compare the ways in (P1 S18): one column a way, four rows: what you get,
 * how long, what happens if you stop paying, the price. The table scrolls on
 * its own on a phone; the page does not.
 */
import { waysInto, type Catalogue, type Course } from "../../../data/catalogue.ts";
import type { School } from "../../../data/port.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { soldBy, useMoney, wayPrice, wayWords } from "./parts.tsx";

export default function Compare({ cat, school, course, onBack }: { cat: Catalogue; school: School; course: Course; onBack: () => void }) {
  const { t, locale } = useI18n();
  const m = useMoney(school);
  const ways = waysInto(cat, course);
  const words = ways.map((w) => wayWords(t, locale, cat, course, w, school));
  const rows: [string, (i: number) => React.ReactNode][] = [
    [t("compare.gets"), (i) => words[i]!.gets],
    [t("compare.howLong"), (i) => words[i]!.howLong],
    [t("compare.ifStop"), (i) => words[i]!.ifStop],
    [t("compare.price"), (i) => wayPrice(t, m, ways[i]!, true)],
  ];
  return (
    <div className="col" style={{ gap: 16 }}>
      <a
        href={`courses/${encodeURIComponent(course.id)}`}
        className="tiny"
        onClick={(e) => {
          e.preventDefault();
          onBack();
        }}
      >
        {t("compare.back", { course: course.title })}
      </a>
      <h1 className="h1">{t("compare.title", { course: course.title })}</h1>
      <div className="tbl-box" tabIndex={0} role="region" aria-label={t("compare.label")}>
        <table className="tbl" aria-label={t("compare.label")}>
          <thead>
            <tr>
              <th scope="col">
                <span className="vh">{t("compare.what")}</span>
              </th>
              {words.map((w, i) => (
                <th key={i} scope="col">
                  {w.compareTitle}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label}>
                <th scope="row">
                  {label}
                </th>
                {ways.map((_, i) => (
                  <td key={i} dir="auto">
                    {cell(i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny">
        {soldBy(t, school)} {t("compare.withdrawal")}
      </p>
    </div>
  );
}
