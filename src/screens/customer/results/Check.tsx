/**
 * S22 Certificate check (P1 S22, S22s): anyone types a certificate's code (or
 * scans its QR) and sees whether it is valid, for which course, under which
 * name (initials unless the student chose their full name, D53), and when.
 *
 * Served today: the code unlocks that one certificate. The name waits on its
 * formula column (`name-formula`), so a connected build leaves the Name row out.
 */
import { useState } from "react";

import { Btn, Field, Icon, Mono, Note } from "../../../components/ui.tsx";
import type { CertificateCheck, School } from "../../../data/port.ts";
import { dateOf } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";

export type CheckState = { kind: "idle" } | { kind: "checking" } | { kind: "found"; check: CertificateCheck } | { kind: "unknown" };

export interface CheckProps {
  school: School;
  code: string;
  state: CheckState;
  /** Scanning a QR code: absent where the browser cannot read one. */
  onScan?: () => void;
  onCode: (code: string) => void;
  onCheck: (code: string) => void;
}

export function CheckResult({ school, check, today = new Date().toISOString().slice(0, 10) }: { school: School; check: CertificateCheck; today?: string }) {
  const { t, locale } = useI18n();
  const expired = check.expiresOn !== null && check.expiresOn.slice(0, 10) < today;
  if (check.revokedAt !== null)
    return (
      <Note tone="t-danger" icon="circle-x">
        <b>{t("check.revoked")}</b> {t("check.revokedOn")} <Mono>{dateOf(locale, check.revokedAt.slice(0, 10))}</Mono>.
      </Note>
    );
  return (
    <section className={`card pad col${expired ? "" : " check-ok"}`} style={{ gap: 12 }} aria-labelledby="check-valid">
      <div className="row">
        <Icon name={expired ? "clock" : "badge-check"} size={28} style={{ color: expired ? "var(--warn)" : "var(--pos)" }} />
        <div className="grow">
          <b id="check-valid" className="check-big">
            {expired ? t("check.expired") : t("check.valid")}
          </b>
          <p className="tiny">{school.certificateTitle}</p>
        </div>
      </div>
      {expired && check.expiresOn !== null ? (
        <Note tone="t-warn" icon="clock">
          {t("check.expiredOn")} <Mono>{dateOf(locale, check.expiresOn.slice(0, 10))}</Mono>.
        </Note>
      ) : null}
      <dl className="check-dl">
        <dt className="tiny">{t("check.course")}</dt>
        <dd>
          <b>{check.courseTitle ?? check.title}</b>
        </dd>
        {check.name !== null ? (
          <>
            <dt className="tiny">{t("check.name")}</dt>
            <dd>
              {check.name}
              {check.initials ? <span className="tiny"> · {t("check.initials")}</span> : null}
            </dd>
          </>
        ) : null}
        <dt className="tiny">{t("check.finished")}</dt>
        <dd>
          <Mono>{dateOf(locale, check.issuedOn)}</Mono>
        </dd>
        {check.expiresOn !== null && !expired ? (
          <>
            <dt className="tiny">{t("check.validUntil")}</dt>
            <dd>
              <Mono>{dateOf(locale, check.expiresOn.slice(0, 10))}</Mono>
            </dd>
          </>
        ) : null}
        <dt className="tiny">{t("check.issuedBy")}</dt>
        <dd>{school.name}</dd>
      </dl>
    </section>
  );
}

export default function Check({ school, code, state, onScan, onCode, onCheck }: CheckProps) {
  const { t } = useI18n();
  const [touched, setTouched] = useState(false);
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("check.title")}</h1>
      <form
        className="row wrap check-form"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (code.trim() !== "") onCheck(code);
        }}
      >
        <Field id="check-code" label={t("check.code")}>
          <input id="check-code" className="in m" value={code} onChange={(e) => onCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} required aria-invalid={touched && code.trim() === ""} />
        </Field>
        <Btn kind="primary" type="submit" disabled={state.kind === "checking"}>
          {t("check.check")}
        </Btn>
        {onScan !== undefined ? (
          <Btn icon="qr-code" onClick={onScan}>
            {t("check.scan")}
          </Btn>
        ) : null}
      </form>
      <div aria-live="polite">
        {state.kind === "found" ? <CheckResult school={school} check={state.check} /> : null}
        {state.kind === "unknown" ? (
          <Note tone="t-n" icon="search">
            {t("check.unknown")}
          </Note>
        ) : null}
      </div>
    </div>
  );
}
