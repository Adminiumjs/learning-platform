/**
 * S14 Grades and certificates (P1 S14): each course's released marks on its
 * scale with its pass mark and category weights, work waiting for a grade,
 * the learner's certificates (print, add to LinkedIn, copy the check link),
 * and their published report cards (S14r, printed on its own page).
 *
 * Served today: `grades` with their items and categories, `certificates`,
 * `report_cards`. On a connected build only marked items are listed.
 */
import { useEffect, useState } from "react";

import { Btn, Chip, Icon, Mono, Note } from "../../../components/ui.tsx";
import type { GradeScale } from "../../../data/catalogue.ts";
import type { CourseGrades, MyCertificate, ReportCardView, School } from "../../../data/port.ts";
import { dateOf } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { certificateState } from "../../../lib/certificates.ts";
import { resultOn, resultShare } from "../../../lib/gradebook.ts";
import { qrPath, type QrPath } from "../../../lib/qr.ts";

type T = ReturnType<typeof useI18n>["t"];

/** "Percent · pass 60", "0–20 · pass 10". */
export function scaleWords(t: T, scale: GradeScale, pass: number | null): string {
  const name = scale === "twenty" ? t("grades.twenty") : scale === "letters" ? t("grades.letters") : t("grades.percent");
  return pass === null ? name : `${name} · ${t("grades.pass", { n: pass })}`;
}

/** "78%" on a percent scale out of 100, else "15 / 20". */
export function markWords(mark: number, outOf: number | null, scale: GradeScale): string {
  if (scale === "percent" && (outOf === null || outOf === 100)) return `${String(mark)}%`;
  return outOf === null ? String(mark) : `${String(mark)} / ${String(outOf)}`;
}

/** "A. D." from "Aylin Demir" (D53's initials). */
export const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w[0]!.toUpperCase()}.`)
    .join(" ");

/** The course's weighted result so far (`lib/gradebook.ts`, the rule E15 shows the teacher), on its scale; null with no mark. */
export function soFarOf(course: CourseGrades): number | null {
  const cats = course.categories.map((c) => ({ id: c.name, name: c.name, weight: c.weight }));
  const items = course.items.map((i) => ({ id: i.id, categoryId: i.category, outOf: i.outOf }));
  return resultOn(resultShare(cats, items, (id) => course.items.find((i) => i.id === id)?.mark ?? null, course.scale), course.scale);
}

function CourseCard({ course }: { course: CourseGrades }) {
  const { t } = useI18n();
  const soFar = soFarOf(course);
  return (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby={`g-${course.courseId}`}>
      <div className="row">
        <h2 className="h2 grow" id={`g-${course.courseId}`}>
          {course.title}
        </h2>
        <Chip>{scaleWords(t, course.scale, course.passMark)}</Chip>
      </div>
      {course.categories.length > 0 ? (
        <p className="tiny">
          {course.categories.map((c, i) => (
            <span key={c.name}>
              {i > 0 ? " · " : ""}
              {c.name}
              {c.weight !== null ? (
                <>
                  {" "}
                  <Mono>{`${String(c.weight)}%`}</Mono>
                </>
              ) : null}
            </span>
          ))}
        </p>
      ) : null}
      <div className="tbl-box" style={{ border: "none" }} tabIndex={0} role="region" aria-labelledby={`g-${course.courseId}`}>
        <table className="tbl" aria-labelledby={`g-${course.courseId}`}>
          <thead>
            <tr>
              <th scope="col">{t("grades.item")}</th>
              <th scope="col">{t("grades.countsAs")}</th>
              <th scope="col">{t("grades.mark")}</th>
            </tr>
          </thead>
          <tbody>
            {course.items.map((i) => (
              <tr key={i.id}>
                <th scope="row">{i.title}</th>
                <td>{i.category ?? ""}</td>
                <td>{i.mark === null ? <Chip>{t("grades.notYet")}</Chip> : <Mono>{markWords(i.mark, i.outOf, course.scale)}</Mono>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {soFar !== null ? (
        <p className="tiny">
          {t("grades.soFar")} <Mono>{course.scale === "twenty" ? `${String(soFar)} / 20` : `${String(soFar)}%`}</Mono>
        </p>
      ) : null}
      {course.waiting.map((w) => (
        <Note key={w} tone="t-info" icon="hourglass">
          {t("grades.waiting", { title: w })}
        </Note>
      ))}
    </section>
  );
}

export interface CertificateCardProps {
  school: School;
  certificate: MyCertificate;
  name: string;
  /** The check page's address, without its protocol ("tessera.example/check"). */
  checkAt: string;
  printing: boolean;
  onPrint: () => void;
  onLinkedIn: () => void;
  onCopy: () => void;
  /** The full check link the printed card's QR holds; no QR without one. */
  link?: string;
  /** Today (`YYYY-MM-DD`): when an expiry has passed. */
  today?: string;
}

/** The check link as a QR (T18): drawn once the generator has loaded, shown on the printed card only. */
export function CertificateQr({ text, label }: { text: string; label: string }) {
  const [qr, setQr] = useState<QrPath | null>(null);
  useEffect(() => {
    let live = true;
    qrPath(text).then(
      (q) => live && setQr(q),
      () => live && setQr(null),
    );
    return () => {
      live = false;
    };
  }, [text]);
  if (qr === null) return null;
  const side = qr.size + 8;
  return (
    <svg className="cert-qr" viewBox={`-4 -4 ${String(side)} ${String(side)}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect x={-4} y={-4} width={side} height={side} fill="#fff" />
      <path d={qr.d} fill="#000" />
    </svg>
  );
}

const todayIso = () => new Date().toISOString().slice(0, 10);

/** One certificate (S14's card), the part a Print prints. */
export function CertificateCard({ school, certificate, name, checkAt, printing, onPrint, onLinkedIn, onCopy, link, today = todayIso() }: CertificateCardProps) {
  const { t, locale } = useI18n();
  const expired = certificateState({ revokedAt: null, expiresOn: certificate.expiresOn }, today) === "expired";
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="card pad cert" data-printing={printing ? "" : undefined}>
        <span className="mark" aria-hidden="true">
          <Icon name="layout-grid" size={20} />
        </span>
        <p className="tiny">{school.certificateTitle}</p>
        <b className="cert-title">{certificate.title}</b>
        <p>
          {name} · <Mono>{dateOf(locale, certificate.issuedOn)}</Mono>
        </p>
        {certificate.code !== null ? (
          <p className="tiny">
            {t("cert.checkAt", { where: checkAt })} · <Mono>{certificate.code}</Mono>
          </p>
        ) : null}
        {certificate.expiresOn !== null && !expired ? (
          <p className="tiny">
            {t("cert.validUntil")} <Mono>{dateOf(locale, certificate.expiresOn)}</Mono>
          </p>
        ) : null}
        {certificate.code !== null && link !== undefined ? <CertificateQr text={link} label={t("cert.qr")} /> : null}
      </div>
      {expired && certificate.expiresOn !== null ? (
        <Note tone="t-warn" icon="clock">
          {t("cert.expiredOn")} <Mono>{dateOf(locale, certificate.expiresOn)}</Mono>.
        </Note>
      ) : null}
      <div className="row wrap">
        <Btn small icon="printer" onClick={onPrint}>
          {t("cert.print")}
        </Btn>
        <Btn small icon="share-2" onClick={onLinkedIn}>
          {t("cert.linkedIn")}
        </Btn>
        {certificate.code !== null ? (
          <Btn small icon="link" onClick={onCopy}>
            {t("cert.copy")}
          </Btn>
        ) : null}
      </div>
    </div>
  );
}

export interface GradesProps {
  school: School;
  grades: readonly CourseGrades[];
  certificates: readonly MyCertificate[];
  reportCards: readonly ReportCardView[];
  name: string;
  checkAt: string;
  printing: string | null;
  onPrint: (code: string) => void;
  onLinkedIn: (certificate: MyCertificate) => void;
  onCopy: (code: string) => void;
  onReport: (id: string) => void;
  /** A code's full check link, for the printed card's QR. */
  linkOf?: (code: string) => string;
  today?: string;
}

export default function Grades({ school, grades, certificates, reportCards, name, checkAt, printing, onPrint, onLinkedIn, onCopy, onReport, linkOf = (code) => `https://${checkAt}/${encodeURIComponent(code)}`, today }: GradesProps) {
  const { t, locale } = useI18n();
  const live = certificates.filter((c) => !c.revoked);
  const revoked = certificates.filter((c) => c.revoked);
  const side = (
    <div className="col" style={{ gap: 16 }}>
      <section className="card pad col" style={{ gap: 12 }} aria-labelledby="g-certs">
        <h2 className="h3" id="g-certs">
          {t("grades.certificates")}
        </h2>
        {live.length === 0 ? <p className="sub">{t("grades.noCertificates")}</p> : null}
        {live.map((c) => (
          <CertificateCard
            key={c.code ?? c.title}
            school={school}
            certificate={c}
            name={c.holder === "" ? name : c.holder}
            checkAt={checkAt}
            printing={printing === (c.code ?? c.title)}
            onPrint={() => onPrint(c.code ?? c.title)}
            onLinkedIn={() => onLinkedIn(c)}
            onCopy={() => onCopy(c.code ?? "")}
            link={c.code === null ? undefined : linkOf(c.code)}
            today={today}
          />
        ))}
        {revoked.map((c) => (
          <Note key={c.code ?? c.title} tone="t-danger" icon="circle-x">
            <b>{c.title}</b> · {t("cert.revokedTitle")}
            {c.revokedAt !== null ? <> · {t("cert.revokedOn", { date: dateOf(locale, c.revokedAt.slice(0, 10)) })}</> : null}
            {c.revokedReason !== null ? (
              <>
                <br />
                {c.revokedReason}
              </>
            ) : null}
          </Note>
        ))}
      </section>
      {reportCards.length > 0 ? (
        <section className="card pad col" style={{ gap: 8 }} aria-labelledby="g-reports">
          <h2 className="h3" id="g-reports">
            {t("grades.reportCards")}
          </h2>
          <ul className="dues">
            {reportCards.map((r) => (
              <li key={r.id}>
                <button type="button" className="due-row" onClick={() => onReport(r.id)}>
                  <Icon name="file-text" size={18} style={{ color: "var(--accent)" }} />
                  <span className="grow">
                    <b>{r.title}</b>
                    {r.publishedAt !== null ? (
                      <>
                        <br />
                        <span className="tiny">
                          {t("report.published")} <Mono>{dateOf(locale, r.publishedAt.slice(0, 10))}</Mono>
                        </span>
                      </>
                    ) : null}
                  </span>
                  <Icon name="chevron-right" size={16} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("nav.grades")}</h1>
      <div className="grades-grid">
        <div className="col" style={{ gap: 16 }}>
          {grades.length === 0 ? (
            <section className="card pad">
              <p className="sub">{t("grades.none")}</p>
            </section>
          ) : (
            grades.map((g) => <CourseCard key={g.courseId} course={g} />)
          )}
        </div>
        {side}
      </div>
    </div>
  );
}
