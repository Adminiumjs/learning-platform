/**
 * S14r The report card, the printed page (P1 S14r): the school's head, the
 * student and class, the scale and pass mark, a line per subject, attendance,
 * the outcome, the teacher's comment, and who published it when.
 *
 * Served today (`report_cards`, `report_card_lines`). The teacher's name and the
 * class are drawn where the source can say: the public side reads neither.
 */
import { Btn, Icon, Mono } from "../../../components/ui.tsx";
import type { ReportCardView, School } from "../../../data/port.ts";
import { dateOf } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { markWords, scaleWords } from "./Grades.tsx";

export interface ReportCardProps {
  school: School;
  card: ReportCardView;
  student: string;
  /** Without them the card is drawn alone (G2: a guardian reads it inside the student's tab). */
  onPrint?: () => void;
  onBack?: () => void;
}

export default function ReportCard({ school, card, student, onPrint, onBack }: ReportCardProps) {
  const { t, locale } = useI18n();
  const outOf = card.scale === "twenty" ? 20 : card.scale === "percent" ? 100 : null;
  return (
    <div className="col" style={{ gap: 16 }}>
      {onBack !== undefined && onPrint !== undefined ? (
        <div className="row no-print">
          <Btn small kind="quiet" icon="arrow-left" onClick={onBack}>
            {t("nav.grades")}
          </Btn>
          <span className="grow" />
          <Btn small kind="primary" icon="printer" onClick={onPrint}>
            {t("cert.print")}
          </Btn>
        </div>
      ) : null}
      <article className="card pad col report-page" style={{ gap: 14 }} aria-labelledby="report-title" data-printing="">
        <header className="row report-head">
          <span className="mark" aria-hidden="true">
            <Icon name="layout-grid" size={18} />
          </span>
          <div className="grow">
            <b>{school.name}</b>
            {school.address !== null ? <p className="tiny">{school.address}</p> : null}
          </div>
          <div style={{ textAlign: "end" }}>
            <h1 className="h3" id="report-title">
              {t("report.title")}
            </h1>
            <p className="tiny">{card.title}</p>
          </div>
        </header>
        <div className="row">
          <span className="grow">
            <b>{student}</b>
            {card.className !== null ? ` · ${card.className}` : ""}
          </span>
          <span className="tiny">{t("report.scale", { scale: scaleWords(t, card.scale, card.passMark) })}</span>
        </div>
        <table className="tbl" aria-labelledby="report-title">
          <thead>
            <tr>
              <th scope="col">{t("report.subject")}</th>
              <th scope="col">{t("grades.mark")}</th>
              <th scope="col">{t("report.comment")}</th>
            </tr>
          </thead>
          <tbody>
            {card.lines.map((l) => (
              <tr key={l.area}>
                <th scope="row">{l.area}</th>
                <td>{l.mark === null ? "" : <Mono>{markWords(l.mark, outOf, card.scale)}</Mono>}</td>
                <td dir="auto">{l.comment ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row">
          <span className="grow">
            {card.attendance !== null ? (
              <>
                {t("report.attendance")} <Mono>{`${String(card.attendance)}%`}</Mono>
              </>
            ) : null}
          </span>
          {card.outcome !== null ? <b dir="auto">{card.outcome}</b> : null}
        </div>
        {card.comment !== null ? (
          <p className="sub" dir="auto">
            {card.comment}
          </p>
        ) : null}
        <p className="tiny">
          {card.teacher !== null ? `${card.teacher} · ` : ""}
          {card.publishedAt !== null ? (
            <>
              {t("report.published")} <Mono>{dateOf(locale, card.publishedAt.slice(0, 10))}</Mono>
            </>
          ) : null}
        </p>
      </article>
    </div>
  );
}
