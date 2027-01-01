/**
 * S4 Membership plans (P5 S4): every active plan, what it opens, its price and
 * how it renews, and Join. Joining is Adminium's (`memberships.start`): the
 * person goes to the payment service's page and comes back member. While no
 * live payment service is on, no Join button is drawn: the school is asked.
 *
 * Join is pressed only with the terms ticked (Adminium refuses a start without them), and, on a plan that opens
 * recorded courses, the legal kit's service start-now line beside it, unticked (D13): what was ticked goes with Join.
 * A membership is never sold as digital content: the member keeps the right to withdraw, and pays for the days used.
 */
import { hasRecorded, partsPlan } from "../../../data/catalogue.ts";
import { useState } from "react";

import { Btn, Check, Chip, Icon, Mono, Note } from "../../../components/ui.tsx";
import type { Catalogue, Plan } from "../../../data/catalogue.ts";
import type { JoinConsent, MyMembership, School } from "../../../data/port.ts";
import { dayOf } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";
import { EVERY, soldBy, useMoney } from "../catalogue/parts.tsx";
import { serviceStartLine } from "../../../lib/startNow.ts";

export interface PlansProps {
  cat: Catalogue;
  school: School;
  memberships: MyMembership[];
  /** Joining online is open (a live payment service); null while it is being read. */
  online: boolean | null;
  /** The reader is under age: a membership is not theirs to take out. */
  minor?: boolean;
  /** The plan whose Join is being sent. */
  sending: string | null;
  onJoin: (planId: string, consent: JoinConsent) => void;
  /** The plan a course page sent the learner to: drawn picked. */
  picked?: string | null;
}

/** Whether a plan opens recorded courses, which start the moment it is joined: its start-now line is then drawn. */
export function opensRecorded(cat: Catalogue, plan: Plan): boolean {
  const opened = plan.covers === "collection" ? cat.courses.filter((c) => plan.courseIds.includes(c.id)) : cat.courses;
  return opened.some((c) => hasRecorded(c.kind));
}

/** A plan's Join: the terms tick, the start-now tick where it applies, and the button, pressed only with the terms. */
function Join({ plan, school, startsNow, primary, sending, onJoin }: { plan: Plan; school: School; startsNow: boolean; primary: boolean; sending: string | null; onJoin: PlansProps["onJoin"] }) {
  const { t, locale } = useI18n();
  const [terms, setTerms] = useState(false);
  const [earlyStart, setEarlyStart] = useState(false);
  return (
    <div className="col" style={{ gap: 8 }}>
      <Check id={`terms-${plan.id}`} checked={terms} onChange={setTerms} label={t("plans.acceptTerms", { school: school.name })} />
      {startsNow ? <Check id={`start-now-${plan.id}`} checked={earlyStart} onChange={setEarlyStart} label={serviceStartLine(locale)} sub={t("plans.startSub")} /> : null}
      <Btn kind={primary ? "primary" : "plain"} style={{ width: "100%" }} disabled={sending !== null || !terms} aria-busy={sending === plan.id} onClick={() => (terms ? onJoin(plan.id, { terms: true, earlyStart: startsNow && earlyStart }) : undefined)}>
        {t("plans.join")}
      </Btn>
    </div>
  );
}

const PERIOD: Record<Plan["period"], MessageKey> = { day: "plans.aDay", week: "plans.aWeek", month: "plans.aMonth", year: "plans.aYear" };

export default function Plans({ cat: all, school, memberships, online, minor = false, sending, onJoin, picked = null }: PlansProps) {
  const { t, locale } = useI18n();
  // A course in parts is its own page's offer (D36), never a plan to pick here.
  const cat = { ...all, plans: all.plans.filter((p) => !partsPlan(p)) };
  const m = useMoney(school);
  const monthly = cat.plans.length > 0 && cat.plans.every((p) => p.period === "month" && p.periodCount === 1);
  const mine = (p: Plan) => memberships.find((x) => x.planId === p.id && x.current);
  const course = (id: string) => cat.courses.find((c) => c.id === id);
  return (
    <div className="col" style={{ gap: 18 }}>
      <h1 className="h1">{t("plans.title")}</h1>
      <p className="sub">{monthly ? `${t("plans.monthly")} ${soldBy(t, school)}` : soldBy(t, school)}</p>
      {online === false ? (
        <Note tone="t-n" icon="info">
          {t("plans.notOnline", { school: school.name })}
        </Note>
      ) : null}
      {minor ? (
        <Note tone="t-n" icon="users-round">
          {t("plans.minor", { age: school.ageOfMajority, school: school.name })}
        </Note>
      ) : null}
      {cat.plans.length === 0 ? (
        <p className="sub">{t("plans.none")}</p>
      ) : (
        <div className="plans">
          {cat.plans.map((p) => {
            const held = mine(p);
            const on = picked === p.id;
            const courses = p.covers === "collection" ? p.courseIds.flatMap((id) => course(id) ?? []) : [];
            return (
              <article key={p.id} className={`card card-lg pad col plan${on ? " on" : ""}`} aria-labelledby={`plan-${p.id}`}>
                <div className="row">
                  <h2 className="h2 grow" id={`plan-${p.id}`}>
                    {p.name}
                  </h2>
                  {held !== undefined ? <Chip tone="t-pos">{t("plans.yours")}</Chip> : null}
                </div>
                <p>
                  <bdi>
                    <b className="m plan-price">{m(p.price)}</b>{" "}
                    <span className="tiny">{p.periodCount === 1 ? t(PERIOD[p.period]) : t(EVERY[p.period], { n: p.periodCount })}</span>
                  </bdi>
                </p>
                {p.description !== null ? <p className="sub">{p.description}</p> : null}
                {courses.length > 0 ? (
                  <ul className="ticks">
                    {courses.map((c) => (
                      <li key={c.id}>
                        <Icon name="check" size={15} style={{ color: "var(--pos)" }} />
                        {c.title}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {p.covers === "credits" ? (
                  <Note tone="t-acc" icon="ticket">
                    {t("plans.creditNote")}
                  </Note>
                ) : null}
                <div className="grow" />
                {held !== undefined ? (
                  <p className="tiny">
                    {held.paidThrough !== null ? (
                      <>
                        {t("plans.paidThrough")} <Mono>{dayOf(locale, held.paidThrough)}</Mono>
                      </>
                    ) : null}
                  </p>
                ) : online === true && !minor ? (
                  <Join plan={p} school={school} startsNow={opensRecorded(cat, p)} primary={on || picked === null} sending={sending} onJoin={onJoin} />
                ) : null}
                <p className="tiny">{t(p.periodCount === 1 && p.period === "month" ? "plans.renewsMonthly" : "plans.renews")}</p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
