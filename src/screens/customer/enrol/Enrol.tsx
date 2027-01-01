/**
 * S5 Enrol (P5 S5, S5s): one way into one course. Buy it, in parts or in a
 * bundle (the start-now box; the payment service's page), join free, use a
 * credit, join the waiting list, or, for a minor, ask a guardian to approve and
 * pay (P2 C is the guardian's side, slice 8). Then what was bought: the start-now
 * record (S5s Confirmed).
 *
 * Each way is a part with its own door (`SCREEN_PARTS.enrol`): checkout waits on
 * LA16, free and credit on LA1, the guardian on LA10. On a connected build a way
 * whose door waits is never linked to (S2 draws no button for it).
 */
import { useState } from "react";

import { Btn, Check, Icon, LinkBtn, Mono, Note, Radio } from "../../../components/ui.tsx";
import { courseIcon } from "../../../components/icons.ts";
import { alsoIn, planOpens, type Catalogue, type Course, type Offer } from "../../../data/catalogue.ts";
import type { EnrolDone, EnrolRequest, Me, MyMembership, Places, School } from "../../../data/port.ts";
import { dayOf, timeOf, yearsOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { askHref, askLine, byline, Fill, kindLabel, soldBy, useMoney } from "../catalogue/parts.tsx";
import type { EnrolWay } from "./route.ts";
import { PrivacyLine } from "../shared/Legal.tsx";
import { digitalStartLine, serviceStartLine } from "../../../lib/startNow.ts";

export interface EnrolProps {
  /** Whether the school takes payments on its pages; null while it is being asked. */
  pays?: boolean | null;
  /** Whether paying in parts is offered on this build (the app's own parts: waiting on a connected one). */
  parts?: boolean;
  cat: Catalogue;
  school: School;
  course: Course;
  way: EnrolWay;
  me: Pick<Me, "minor">;
  /** The learner's current membership with credits (the credit way). */
  member: MyMembership | undefined;
  places: Places | null;
  guardian: { name: string } | null;
  done: EnrolDone | null;
  sending: boolean;
  onEnrol: (req: EnrolRequest) => void;
  onWait: (classId: string) => void;
  onCourse: () => void;
  onPlans: () => void;
}

const first = (name: string) => name.split(/\s+/)[0] ?? name;

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card pad col enrol-card" aria-label={title}>
      <b>{title}</b>
      {children}
    </section>
  );
}

/** What was bought (S5s Confirmed): the amount, when, the start-now answer, who sold it. */
function Confirmed({ school, title, done, onCourse }: { school: School; title: string; done: Extract<EnrolDone, { kind: "paid" }>; onCourse: () => void }) {
  const { t, locale } = useI18n();
  const m = useMoney(school);
  const when = (iso: string) => (
    <Mono>
      {dayOf(locale, zonedDay(iso, school.zone))}, {timeOf(locale, iso, school.zone)}
    </Mono>
  );
  return (
    <section className="card pad col enrol-card" aria-labelledby="done-h">
      <Note tone="t-pos" icon="circle-check">
        <span id="done-h">
          <b>{t("enrol.yours")}</b> {title}.
        </span>
      </Note>
      <dl className="facts">
        <dt>{t("enrol.paid")}</dt>
        <dd>
          <Mono>{m(done.amount)}</Mono>
        </dd>
        <dt>{t("enrol.on")}</dt>
        <dd>{when(done.at)}</dd>
        <dt>{t("enrol.startNow")}</dt>
        <dd>
          {done.startNow === true && done.withdrawUntil !== null ? (
            // A service started at once keeps the right (§ 357a BGB): what was had by then is paid for.
            <Fill text={t("enrol.startAskedService")} parts={{ until: <Mono>{dayOf(locale, zonedDay(done.withdrawUntil, school.zone))}</Mono> }} />
          ) : done.startNow === true ? (
            t("enrol.startAsked")
          ) : done.withdrawUntil !== null ? (
            <Fill text={t("enrol.startNotAsked")} parts={{ until: <Mono>{dayOf(locale, zonedDay(done.withdrawUntil, school.zone))}</Mono> }} />
          ) : (
            t("enrol.startNotAskedPlain")
          )}
        </dd>
        <dt>{t("enrol.soldBy")}</dt>
        <dd>{school.name}</dd>
      </dl>
      <Btn kind="primary" icon="circle-play" onClick={onCourse}>
        {t("enrol.openCourse")}
      </Btn>
    </section>
  );
}

function Buy({ cat, school, course, offer, me, guardian, done, sending, onEnrol, onCourse, pays = true, parts: partsOffered = true }: EnrolProps & { offer: Offer }) {
  const { t, locale } = useI18n();
  const m = useMoney(school);
  const inParts = partsOffered ? offer.parts : null;
  const [parts, setParts] = useState(inParts !== null);
  const [startNow, setStartNow] = useState(false);
  const service = offer.kind !== "recorded";
  const title = offer.bundle ? offer.title : course.title;
  const others = offer.bundle ? alsoIn(cat, { kind: "bundle", offer }, "") : [];
  if (done?.kind === "paid") return <Confirmed school={school} title={title} done={done} onCourse={onCourse} />;
  const by = byline(t, course);
  const summary = (
    <section className="card pad col" aria-labelledby="buy-what">
      <div className="row" style={{ alignItems: "flex-start" }}>
        <Icon name={offer.bundle ? "layers" : courseIcon(course.icon)} size={22} style={{ color: "var(--accent)", marginTop: 2 }} />
        <span className="grow">
          <b id="buy-what">{title}</b>
          <br />
          <span className="tiny">
            {offer.bundle ? others.map((c) => c.title).join(t("course.and")) : <>{kindLabel(t, course)}{by !== null ? <> · {by}</> : null}</>}
          </span>
        </span>
        <b className="m">
          <bdi>{m(offer.price)}</bdi>
        </b>
      </div>
      <p className="sub">{offer.kind === "mixed" ? t("enrol.mixedHow") : service ? t("enrol.serviceHow") : t("way.buyCond", { school: school.name, years: yearsOf(locale, school.keepYears) })}</p>
    </section>
  );
  const minor = me.minor;
  const ask = askHref(t, school, title);
  // Nothing is sold here now: its first day has not come, or the school takes no payments on its pages.
  const closed =
    offer.from !== null ? (
      <section className="card pad col" style={{ gap: 12 }}>
        <Note tone="t-n" icon="calendar-days">
          <Fill text={t("way.onSaleFrom")} parts={{ day: <Mono>{dayOf(locale, zonedDay(offer.from, school.zone))}</Mono> }} />
        </Note>
      </section>
    ) : pays === false ? (
      <section className="card pad col" style={{ gap: 12 }}>
        <Note tone="t-n" icon="info">
          {askLine(t, school)}
        </Note>
        {ask !== null ? (
          <LinkBtn kind="primary" icon="mail" href={ask}>
            {t("way.ask")}
          </LinkBtn>
        ) : null}
      </section>
    ) : null;
  const pay = closed ?? (
    <section className="card pad col" aria-labelledby="pay-h" style={{ gap: 12 }}>
      <h2 className="h3" id="pay-h">
        {minor ? t("enrol.guardianTitle") : t("enrol.startNowQ")}
      </h2>
      {minor ? (
        done?.kind === "asked" ? (
          <Note tone="t-pos" icon="send">
            {t("enrol.asked", { name: done.guardian })}
          </Note>
        ) : guardian !== null ? (
          <>
            <Note tone="t-info" icon="users-round">
              {t("enrol.minor", { name: guardian.name })}
            </Note>
            <Btn kind="primary" icon="send" disabled={sending} aria-busy={sending} onClick={() => onEnrol({ way: "guardian", offerId: offer.id })}>
              {t("enrol.ask", { name: first(guardian.name) })}
            </Btn>
          </>
        ) : (
          <Note tone="t-n" icon="users-round">
            {t("enrol.minorNoGuardian", { school: school.name })}
          </Note>
        )
      ) : (
        <>
          {inParts !== null ? (
            <div role="radiogroup" aria-label={t("enrol.howPay")} className="col" style={{ gap: 8 }}>
              <Radio name="pay" checked={!parts} onChange={() => setParts(false)} label={t("enrol.payOnce", { amount: m(offer.price) })} />
              <Radio name="pay" checked={parts} onChange={() => setParts(true)} label={t("enrol.payParts", { n: inParts.n, each: m(inParts.each) })} sub={t("enrol.partsFail")} />
            </div>
          ) : null}
          {service ? (
            <Check id="start-now" checked={startNow} onChange={setStartNow} label={serviceStartLine(locale)} />
          ) : (
            <Check id="start-now" checked={startNow} onChange={setStartNow} label={digitalStartLine(locale) ?? t("enrol.startDigital")} sub={t("enrol.startDigitalSub")} />
          )}
          <div className="sep" />
          <div className="row">
            <span className="grow">{school.vatRate !== null && school.pricesIncludeVat ? t("enrol.totalVat", { rate: school.vatRate }) : t("enrol.total")}</span>
            <b className="m">
              <bdi>{m(offer.price)}</bdi>
            </b>
          </div>
          <Btn kind="primary" icon="external-link" disabled={sending || pays === null} aria-busy={sending} onClick={() => onEnrol({ way: "buy", offerId: offer.id, parts: parts && inParts !== null, startNow, lang: locale })}>
            {t("enrol.pay")}
          </Btn>
          <PrivacyLine>{t("legal.buyLine", { school: school.name })}</PrivacyLine>
          <p className="tiny">{t("enrol.agree", { school: school.name })}</p>
        </>
      )}
    </section>
  );
  return (
    <div className="col" style={{ gap: 18 }}>
      <h1 className="h1">{t("enrol.buy")}</h1>
      <div className="buy-wrap">
        <div className="buy">
          {summary}
          {pay}
        </div>
      </div>
    </div>
  );
}

export default function Enrol(props: EnrolProps) {
  const { t, locale } = useI18n();
  const { cat, school, course, way, member, places, done, sending, onEnrol, onWait, onCourse, onPlans } = props;
  if (way.kind === "offer") {
    const offer = cat.offers.find((o) => o.id === way.offerId && o.courseIds.includes(course.id) && !o.seats);
    if (offer !== undefined) return <Buy {...props} offer={offer} />;
  }
  const opened =
    done?.kind === "opened" ? (
      <>
        <Note tone="t-pos" icon="circle-check">
          <b>{t("enrol.yours")}</b> {course.title}.
        </Note>
        <Btn kind="primary" icon="circle-play" onClick={onCourse}>
          {t("enrol.openCourse")}
        </Btn>
      </>
    ) : null;
  const body = (() => {
    switch (way.kind) {
      case "free":
        return (
          <Card title={course.title}>
            <p className="sub">{course.dripDays === 7 ? t("enrol.freeWeekly") : course.dripDays !== null ? t("enrol.freeDrip", { n: course.dripDays }) : t("enrol.free")}</p>
            {opened ?? (
              <Btn kind="primary" disabled={sending} aria-busy={sending} onClick={() => onEnrol({ way: "free", courseId: course.id })}>
                {t("enrol.joinFree")}
              </Btn>
            )}
          </Card>
        );
      case "credit": {
        const plan = cat.plans.find((p) => p.id === member?.planId);
        const left = member?.creditsLeft ?? null;
        return (
          <Card title={course.title}>
            {opened ??
              (member === undefined || plan === undefined || left === null || left < 1 ? (
                <>
                  <Note tone="t-n" icon="ticket">
                    {t("enrol.noCredit")}
                  </Note>
                  <Btn onClick={onPlans}>{t("enrol.seePlans")}</Btn>
                </>
              ) : (
                <>
                  <p className="sub">
                    <Fill
                      text={t(member.paidThrough !== null ? "enrol.credit" : "enrol.creditOpen", { n: left, plan: plan.name })}
                      parts={{ until: <Mono>{member.paidThrough !== null ? dayOf(locale, member.paidThrough) : ""}</Mono> }}
                    />
                  </p>
                  <Btn kind="primary" icon="ticket" disabled={sending} aria-busy={sending} onClick={() => onEnrol({ way: "credit", courseId: course.id, membershipId: member.id })}>
                    {t("enrol.useCredit")}
                  </Btn>
                </>
              ))}
          </Card>
        );
      }
      case "membership": {
        // A plan that opens the course (LA60): the member starts it; it stays open while the membership is current.
        const plan = cat.plans.find((p) => p.id === member?.planId);
        return (
          <Card title={course.title}>
            {opened ??
              (member === undefined || !member.current || plan === undefined || !planOpens(plan, course.id) ? (
                <>
                  <Note tone="t-n" icon="repeat">
                    {t("enrol.notCovered")}
                  </Note>
                  <Btn onClick={onPlans}>{t("enrol.seePlans")}</Btn>
                </>
              ) : (
                <>
                  <p className="sub">{t("enrol.member", { plan: plan.name })}</p>
                  <Btn kind="primary" icon="circle-play" disabled={sending} aria-busy={sending} onClick={() => onEnrol({ way: "membership", courseId: course.id, membershipId: member.id })}>
                    {t("enrol.memberStart")}
                  </Btn>
                </>
              ))}
          </Card>
        );
      }
      case "wait":
      case "offer":
        return (
          <Card title={course.title}>
            {places === null || !places.full ? (
              <Note tone="t-n" icon="info">
                {t("enrol.notFull")}
              </Note>
            ) : places.mine ? (
              <Note tone="t-pos" icon="circle-check">
                {t("enrol.onList")}
              </Note>
            ) : (
              <>
                <Note tone="t-n" icon="users-round">
                  {t("enrol.full")}
                </Note>
                <Btn kind="primary" disabled={sending} aria-busy={sending} onClick={() => onWait(places.classId)}>
                  {t("enrol.joinList")}
                </Btn>
              </>
            )}
            {places !== null && places.waiting > 0 ? (
              <p className="tiny">
                <Fill text={t("enrol.waiting")} parts={{ n: <Mono>{places.waiting}</Mono> }} />
              </p>
            ) : null}
          </Card>
        );
    }
  })();
  return (
    <div className="col narrow" style={{ gap: 18 }}>
      <h1 className="h1">{t("enrol.title")}</h1>
      {body}
      <p className="tiny">{soldBy(t, school)}</p>
    </div>
  );
}
