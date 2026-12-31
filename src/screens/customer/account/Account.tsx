/**
 * S20 Account (P1 S20, S20s): the learner's details, the way to the money
 * pages (P5 S20m), who follows their learning (accept, decline, end; a
 * minor's link is the office's), their applications, their devices and
 * their data (download, ask to erase).
 *
 * Served today: details (`people` PATCH), applications, sign out everywhere,
 * ask to erase (Adminium's forget). Guardians are LA10's doors, devices LA13's,
 * the download on LA25: a part that waits is not drawn (`null`).
 */
import { useState } from "react";

import { Btn, Chip, Field, Icon, Mono, Note } from "../../../components/ui.tsx";
import type { DeviceView, GuardianLinkView, Me } from "../../../data/port.ts";
import type { StillPaying } from "../../../data/stillPaying.ts";
import { dateOf, dayOf, timeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { LANGUAGES, matchLanguage, NATIVE, type Language } from "../../../i18n/locale.ts";

export type MoneyTab = "purchases" | "membership" | "invoices" | "withdraw";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .slice(0, 2)
    .join("");

export interface AccountProps {
  zone: string;
  me: Me;
  /** Each open application, named. */
  applications: readonly { title: string; state: string }[];
  /** null: the part waits (LA10, LA13). */
  links: readonly GuardianLinkView[] | null;
  devices: readonly DeviceView[] | null;
  canDownload: boolean;
  saving: boolean;
  /** `language`: null where it stays as it is. */
  onSave: (name: string, language: Language | null) => void;
  onAnswer: (linkId: string, accept: boolean) => void;
  onEnd: (link: GuardianLinkView) => void;
  onMoney: (tab: MoneyTab) => void;
  onSignOutEverywhere: () => void;
  onDownload: () => void;
  onErase: () => void;
}

function Follows({ zone, links, onAnswer, onEnd }: { zone: string; links: readonly GuardianLinkView[]; onAnswer: AccountProps["onAnswer"]; onEnd: AccountProps["onEnd"] }) {
  const { t, locale } = useI18n();
  const day = (iso: string) => dayOf(locale, zonedDay(iso, zone));
  const office = links.find((l) => l.byOffice && l.state === "active");
  return (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="ac-follow">
      <h2 className="h2" id="ac-follow">
        {t("acct.follow")}
      </h2>
      {links.length === 0 ? <p className="tiny">{t("acct.followNone")}</p> : null}
      {links.map((l) =>
        l.state === "asked" ? (
          <div key={l.id} className="card pad-s col follow-ask" style={{ gap: 8 }}>
            <div className="row">
              <span className="av" aria-hidden="true">
                {initials(l.name)}
              </span>
              <span className="grow">
                {t("acct.wants", { name: l.name })}
                <br />
                <span className="tiny">{t("acct.wantsSees")}</span>
              </span>
            </div>
            <div className="row">
              <Btn small kind="primary" onClick={() => onAnswer(l.id, true)}>
                {t("acct.accept")}
              </Btn>
              <Btn small onClick={() => onAnswer(l.id, false)}>
                {t("acct.decline")}
              </Btn>
            </div>
          </div>
        ) : (
          <div key={l.id} className="row card pad-s">
            <span className="av" aria-hidden="true">
              {initials(l.name)}
            </span>
            <span className="grow">
              <b>{l.name}</b>
              <br />
              <span className="tiny">
                {l.state === "ended" && l.endedOn !== null ? (
                  <>
                    {l.endedByMe ? t("acct.endedByYou") : t("acct.ended")} <Mono>{day(l.endedOn)}</Mono>
                  </>
                ) : l.state === "waiting" ? (
                  t("acct.waitingOffice")
                ) : l.since !== null ? (
                  <>
                    {t("acct.activeSince")} <Mono>{day(l.since)}</Mono>
                    {l.byOffice ? `, ${t("acct.byOffice")}` : ""}
                  </>
                ) : null}
              </span>
            </span>
            {l.state === "ended" ? <Chip>{t("acct.chipEnded")}</Chip> : l.state === "waiting" ? <Chip tone="t-warn">{t("acct.chipWaiting")}</Chip> : <Chip tone="t-pos">{t("acct.chipActive")}</Chip>}
            {l.state === "active" && !l.byOffice ? (
              <Btn small kind="quiet" onClick={() => onEnd(l)}>
                {t("acct.end")}
              </Btn>
            ) : null}
          </div>
        ),
      )}
      {office !== undefined ? <p className="tiny">{t(office.copies ? "acct.officeSeesCopies" : "acct.officeSees", { name: office.name.split(" ")[0]! })}</p> : null}
    </section>
  );
}

export default function Account(props: AccountProps) {
  const { zone, me, applications, links, devices, canDownload, saving, onSave, onMoney, onSignOutEverywhere, onDownload, onErase } = props;
  const { t, locale } = useI18n();
  const [name, setName] = useState(me.name ?? "");
  // The office may have typed any language there. One the pages don't speak stays until another is picked.
  const [lang, setLang] = useState<Language | null>(null);
  const changed = name.trim() !== (me.name ?? "") || (lang !== null && lang !== me.language);
  const day = (iso: string) => dayOf(locale, zonedDay(iso, zone));
  const details = (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="ac-details">
      <h2 className="h3" id="ac-details">
        {t("acct.details")}
      </h2>
      <form
        className="col"
        style={{ gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (changed && name.trim() !== "") onSave(name, lang === me.language ? null : lang);
        }}
      >
        <Field id="ac-n" label={t("acct.name")}>
          <input id="ac-n" className="in" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={120} />
        </Field>
        <Field id="ac-l" label={t("acct.language")}>
          <select id="ac-l" className="in" value={lang ?? matchLanguage(me.language) ?? locale} onChange={(e) => setLang(e.target.value as Language)}>
            {LANGUAGES.map((l) => (
              <option key={l} value={l} lang={l}>
                {NATIVE[l]}
              </option>
            ))}
          </select>
        </Field>
        {changed ? (
          <div className="row">
            <Btn small kind="primary" type="submit" disabled={saving}>
              {t("acct.save")}
            </Btn>
          </div>
        ) : null}
      </form>
    </section>
  );
  const money = (
    <section className="card pad col" style={{ gap: 4 }} aria-labelledby="ac-money">
      <h2 className="h3" id="ac-money">
        {t("acct.money")}
      </h2>
      <ul className="links">
        {(["purchases", "membership", "invoices", "withdraw"] as const).map((k) => (
          <li key={k}>
            <button type="button" className="link-row" onClick={() => onMoney(k)}>
              <span className="grow">{t(`acct.m.${k}`)}</span>
              <Icon name="chevron-right" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
  const apps = (
    <section className="card pad col" style={{ gap: 8 }} aria-labelledby="ac-apps">
      <h2 className="h3" id="ac-apps">
        {t("acct.applications")}
      </h2>
      {applications.length === 0 ? (
        <p className="tiny">{t("acct.noneOpen")}</p>
      ) : (
        applications.map((a) => (
          <div key={a.title} className="row">
            <span className="grow">{a.title}</span>
            <Chip tone={a.state === "accepted" ? "t-pos" : a.state === "declined" ? "t-n" : "t-warn"}>{a.state === "accepted" ? t("acct.appAccepted") : a.state === "declined" ? t("acct.appDeclined") : t("acct.appWaiting")}</Chip>
          </div>
        ))
      )}
    </section>
  );
  const device = (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="ac-devices">
      <h2 className="h3" id="ac-devices">
        {t("acct.devices")}
      </h2>
      {(devices ?? []).map((d) => (
        <div key={d.id} className="row">
          <Icon name={d.kind} size={18} />
          <span className="grow">
            <b>{d.name}</b>
            <br />
            <span className="tiny">
              {d.thisDevice ? t("acct.thisDevice") : null}
              {d.thisDevice && d.keptUntil !== null ? (
                <>
                  {" · "}
                  {t("acct.keptUntil")} <Mono>{day(d.keptUntil)}</Mono>
                </>
              ) : null}
              {!d.thisDevice && d.lastSeen !== null ? (
                <>
                  {t("acct.lastSeen")} <Mono>{day(d.lastSeen)}</Mono>
                </>
              ) : null}
            </span>
          </span>
        </div>
      ))}
      <Btn kind="danger" small icon="log-out" className="wide" onClick={onSignOutEverywhere}>
        {t("menu.signOutEverywhere")}
      </Btn>
    </section>
  );
  const data = (
    <section className="card pad col" style={{ gap: 12 }} aria-labelledby="ac-data">
      <h2 className="h3" id="ac-data">
        {t("acct.myData")}
      </h2>
      <div className="row wrap">
        {canDownload ? (
          <Btn small icon="download" onClick={onDownload}>
            {t("acct.download")}
          </Btn>
        ) : null}
        <Btn small kind="danger" onClick={onErase}>
          {t("acct.erase")}
        </Btn>
      </div>
      <p className="tiny">{t("acct.moneyKept")}</p>
    </section>
  );
  const follow = links === null ? null : <Follows zone={zone} links={links} onAnswer={props.onAnswer} onEnd={props.onEnd} />;
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("menu.account")}</h1>
      {me.minor && links === null ? <Note tone="t-info" icon="users">{t("acct.minorNote")}</Note> : null}
      <div className="acct-grid">
        <div className="col acct-left" style={{ gap: 16 }}>
          {details}
          {money}
        </div>
        <div className="col acct-right" style={{ gap: 16 }}>
          {follow}
          {apps}
          {device}
          {data}
        </div>
      </div>
    </div>
  );
}

/** S20s End: an adult ends a guardian's access at once. */
export function EndLink({ link, sending, onKeep, onEnd }: { link: GuardianLinkView; sending: boolean; onKeep: () => void; onEnd: () => void }) {
  const { t } = useI18n();
  const first = link.name.split(" ")[0]!;
  return (
    <div className="col" style={{ gap: 12 }}>
      <h2 className="h2" id="end-title">
        {t("acct.endTitle", { name: first })}
      </h2>
      <p className="sub">{t("acct.endText", { name: link.name, first })}</p>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" onClick={onKeep}>
          {t("acct.keep")}
        </Btn>
        <Btn kind="danger" disabled={sending} onClick={onEnd}>
          {t("acct.endNow")}
        </Btn>
      </div>
    </div>
  );
}

/** S20 Ask to erase: what it does, before Adminium asks for a fresh sign-in. */
export function Erase({ sending, onKeep, onErase }: { sending: boolean; onKeep: () => void; onErase: () => void }) {
  const { t } = useI18n();
  return (
    <div className="col" style={{ gap: 12 }}>
      <h2 className="h2" id="erase-title">
        {t("acct.eraseTitle")}
      </h2>
      <p className="sub">{t("acct.eraseText")}</p>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" onClick={onKeep}>
          {t("acct.keep")}
        </Btn>
        <Btn kind="danger" disabled={sending} onClick={onErase}>
          {t("acct.eraseNow")}
        </Btn>
      </div>
    </div>
  );
}

/** S20 Ask to erase, not possible yet: why, and the way to the membership. Nothing was erased. */
export function EraseNotYet({ why, zone, looking, onKeep, onMembership, onRetry }: { why: StillPaying | "unread"; zone: string; looking: boolean; onKeep: () => void; onMembership: () => void; onRetry: () => void }) {
  const { t, locale } = useI18n();
  const day = why !== "unread" && why.until !== null ? dateOf(locale, zonedDay(why.until, zone)) : null;
  const words =
    why === "unread"
      ? t("acct.eraseUnread")
      : why.reason === "ends-later" && day !== null
        ? t("acct.eraseEndsLater", { day })
        : why.reason === "starting"
          ? why.until !== null && day !== null
            ? t("acct.eraseStartingUntil", { time: `${day}, ${timeOf(locale, why.until, zone)}` })
            : t("acct.eraseStarting")
          : t("acct.eraseRunning");
  return (
    <div className="col" style={{ gap: 12 }}>
      <h2 className="h2" id="erase-title">
        {t("acct.eraseNotYet")}
      </h2>
      <p role="alert">{words}</p>
      <div className="row wrap" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" onClick={onKeep}>
          {t("common.close")}
        </Btn>
        {why === "unread" ? (
          <Btn kind="primary" disabled={looking} onClick={onRetry}>
            {t("common.tryAgain")}
          </Btn>
        ) : (
          <Btn kind="primary" onClick={onMembership}>
            {t("acct.seeMembership")}
          </Btn>
        )}
      </div>
    </div>
  );
}
