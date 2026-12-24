/**
 * What the two pages for leaving a contract share (`Withdraw.tsx`, `Cancel.tsx`): a field that says what is wrong with
 * it, the receipt with its Print button, and the address of a message that did not arrive.
 */
import { type FieldProblem } from "@adminiumjs/legal-kit";
import { useEffect, useRef, type InputHTMLAttributes, type ReactNode, type RefObject } from "react";

import { Btn, Icon, Mono, Note } from "../../../components/ui.tsx";
import type { School } from "../../../data/port.ts";
import { dateOf, timeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";

/** What to say about a text the legal kit's check refused; `empty` when nothing was typed. */
export const says = (problem: FieldProblem, empty: MessageKey): MessageKey =>
  problem === "missing" ? empty : problem === "digits" ? "leave.errDigits" : problem === "too-long" ? "leave.errLong" : problem === "email" ? "signin.errEmail" : "leave.errPlain";

export function TextField({ id, label, hint, error, ...rest }: { id: string; label: string; hint?: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const described = [hint === undefined ? "" : `${id}-h`, error === undefined ? "" : `${id}-e`].filter((x) => x !== "").join(" ");
  return (
    <div className="fld">
      <label className="lbl" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="in" aria-invalid={error !== undefined} aria-describedby={described === "" ? undefined : described} {...rest} />
      {hint !== undefined ? (
        <span className="tiny" id={`${id}-h`}>
          {hint}
        </span>
      ) : null}
      {error !== undefined ? <Wrong id={`${id}-e`}>{error}</Wrong> : null}
    </div>
  );
}

export const Wrong = ({ id, children }: { id: string; children: ReactNode }) => (
  <span className="tiny leave-wrong" id={id}>
    <Icon name="circle-alert" size={14} />
    {children}
  </span>
);

/** After a press that found something wrong, the first such field takes the keyboard. */
export function useFirstWrong(form: RefObject<HTMLFormElement | null>, wrong: object) {
  useEffect(() => {
    if (Object.keys(wrong).length > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [form, wrong]);
}

/** Nothing arrived, or too much came from here: what to do instead. An e-mail to the school counts too. */
export function NotSent({ why, school }: { why: "away" | "often"; school: School }) {
  const { t } = useI18n();
  return (
    <Note tone={why === "often" ? "t-warn" : "t-danger"} icon={why === "often" ? "clock" : "circle-alert"} alert>
      {school.email === null ? t(why === "often" ? "leave.oftenPlain" : "leave.failedPlain") : t(why === "often" ? "leave.often" : "leave.failed", { email: school.email })}
    </Note>
  );
}

/** What was sent and the moment it arrived, to print or save: the page itself is the receipt, and the e-mail repeats it. */
export function Receipt({ title, at, zone, rows, children }: { title: string; at: string; zone: string; rows: readonly [string, ReactNode][]; children: ReactNode }) {
  const { t, locale } = useI18n();
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo?.(0, 0);
    head.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="narrow leave" data-printing>
      <div className="col" style={{ gap: 6 }} role="status">
        <Icon name="circle-check" size={30} style={{ color: "var(--pos)" }} />
        <h1 className="h1" ref={head} tabIndex={-1}>
          {title}
        </h1>
      </div>
      <dl className="card pad leave-said">
        <dt>{t("leave.received")}</dt>
        <dd>
          <Mono>
            {dateOf(locale, zonedDay(at, zone))}, {timeOf(locale, at, zone)}
          </Mono>
        </dd>
        {rows.map(([label, value]) => (
          <div key={label} style={{ display: "contents" }}>
            <dt>{label}</dt>
            <dd>
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      {children}
      <div className="row wrap no-print">
        <Btn icon="printer" onClick={() => window.print()}>
          {t("leave.print")}
        </Btn>
      </div>
    </div>
  );
}
