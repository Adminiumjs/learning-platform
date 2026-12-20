/**
 * S21 Team (P1 S21): the seats a company bought, who holds each and whether
 * they started (never their marks or answers), invite by e-mail, remove a
 * holder or cancel an invite. Served by the seats door (LA6), as on the sample.
 */
import { useState } from "react";

import { Btn, Chip, Field, Icon, Mono } from "../../../components/ui.tsx";
import type { TeamView } from "../../../data/port.ts";
import { dayOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { maskEmail } from "../signInFlow.ts";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .slice(0, 2)
    .join("");

export interface TeamProps {
  zone: string;
  team: TeamView;
  sending: boolean;
  onInvite: (email: string) => void;
  onRemove: (id: string, invite: boolean) => void;
}

export default function Team({ zone, team, sending, onInvite, onRemove }: TeamProps) {
  const { t, locale } = useI18n();
  const [email, setEmail] = useState("");
  const used = team.holders.length;
  const pending = team.invites.length;
  const free = Math.max(0, team.seats - used - pending);
  const domain = team.company.toLowerCase().split(/\s+/)[0] ?? "company";
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("team.title", { company: team.company.replace(/\s+S\.L\.$/, "") })}</h1>
      <section className="card pad col" style={{ gap: 12 }} aria-labelledby="team-seats">
        <div className="row wrap">
          <b className="grow" id="team-seats">
            {team.course} · <Mono>{String(team.seats)}</Mono> {t("team.seats")}
          </b>
          <span className="tiny">{t(team.invites.length === 1 ? "team.counts" : "team.countsMany", { used, pending, free })}</span>
        </div>
        <div className="bar" aria-hidden="true" style={{ height: 10 }}>
          <span style={{ width: `${String(Math.round(((used + pending) / Math.max(1, team.seats)) * 100))}%` }} />
        </div>
        <form
          className="row wrap invite-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim() !== "" && free > 0) {
              onInvite(email);
              setEmail("");
            }
          }}
        >
          <Field id="seat-e" label={t("team.invite")}>
            <input id="seat-e" type="email" className="in" placeholder={`name@${domain}.example`} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
          </Field>
          <Btn kind="primary" type="submit" icon="user-plus" disabled={sending || free === 0}>
            {t("team.inviteBtn")}
          </Btn>
        </form>
        <p className="tiny">{t("team.privacy")}</p>
      </section>
      <div className="tbl-box" tabIndex={0} role="region" aria-label={t("team.table")}>
        <table className="tbl" aria-label={t("team.table")}>
          <thead>
            <tr>
              <th scope="col">{t("team.person")}</th>
              <th scope="col">{t("team.status")}</th>
              <th scope="col">
                <span className="vh">{t("team.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {team.holders.map((h) => (
              <tr key={h.id}>
                <th scope="row">
                  <span className="row" style={{ gap: 6 }}>
                    <span className="av av-s" aria-hidden="true">
                      {initials(h.name)}
                    </span>
                    {h.name}
                  </span>
                </th>
                <td>{h.status === "finished" ? <Chip tone="t-pos">{t("team.finished")}</Chip> : h.status === "started" ? <Chip tone="t-acc">{t("team.started")}</Chip> : <Chip>{t("team.notStarted")}</Chip>}</td>
                <td>
                  <Btn small kind="quiet" disabled={sending} onClick={() => onRemove(h.id, false)} aria-label={t("team.removeWho", { name: h.name })}>
                    {t("team.remove")}
                  </Btn>
                </td>
              </tr>
            ))}
            {team.invites.map((i) => (
              <tr key={i.id}>
                <th scope="row">
                  <span className="row" style={{ gap: 6 }}>
                    <Icon name="mail" size={16} />
                    <Mono>{maskEmail(i.email)}</Mono>
                  </span>
                </th>
                <td>
                  <Chip tone="t-warn">{t("team.invited", { day: dayOf(locale, zonedDay(i.sent, zone)) })}</Chip>
                </td>
                <td>
                  <Btn small kind="quiet" disabled={sending} onClick={() => onRemove(i.id, true)} aria-label={t("team.cancelWho", { email: maskEmail(i.email) })}>
                    {t("team.cancelInvite")}
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
