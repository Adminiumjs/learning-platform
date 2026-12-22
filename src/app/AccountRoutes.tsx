/**
 * Slice 7's views, each with its own reads: S20 Account (`account`), S20m
 * Account · money (`money/<tab>`) with its steps (S20s), S21 Team (`team`)
 * and S23 Referrals (`referrals`). A part whose read waits on an engine
 * change is left out (`waiting` → null).
 */
import { partsPlan } from "../data/catalogue.ts";
import { useState, type ReactNode } from "react";

import { CantReach, Loading, NothingYet } from "../components/States.tsx";
import { WithdrawRefused, type GuardianLinkView, type LearnerPort, type Me, type PurchaseView, type School, type WithdrawalView } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { dayOf, zonedDay } from "../i18n/format.ts";
import Account, { EndLink, Erase, type MoneyTab } from "../screens/customer/account/Account.tsx";
import Money, { CancelSheet, ChangeSheet, WithdrawMembershipSheet, WithdrawSteps, type MemberCard, type OpenMembership } from "../screens/customer/account/Money.tsx";
import Referrals from "../screens/customer/account/Referrals.tsx";
import Team from "../screens/customer/account/Team.tsx";
import { app, go, refresh, refreshMine } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";
import { partOffered } from "./screens.ts";

type A<T> = { status: string; value?: T };
const ready = <T,>(a: A<T>): T | null => (a.status === "ready" ? (a.value ?? null) : null);
const failed = () => app.set({ toast: "talk.notSent" });

/** A sheet over the page (the comps' dialogs). */
function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="dlg-back" onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="dlg pad" role="dialog" aria-modal="true" aria-labelledby={label}>
        {children}
      </div>
    </div>
  );
}

const TABS: readonly MoneyTab[] = ["purchases", "membership", "invoices", "withdraw"];
export const moneyTabOf = (rest: string | null): MoneyTab => (TABS.includes(rest as MoneyTab) ? (rest as MoneyTab) : "purchases");

export function AccountRoute({ port, school, me, onSignOutEverywhere }: { port: LearnerPort; school: School; me: Me; onSignOutEverywhere: () => void }) {
  const { t } = useI18n();
  const links = useAsync(() => port.guardianLinks(), [port]);
  const devices = useAsync(() => port.devices(), [port]);
  const { mine, catalogue } = app.get();
  const [saving, setSaving] = useState(false);
  const [ending, setEnding] = useState<GuardianLinkView | null>(null);
  const [erasing, setErasing] = useState(false);
  const canDownload = partOffered("account", "download", port.source);
  const applications = (mine?.applications ?? []).map((a) => ({ title: catalogue?.programmes.find((p) => p.id === a.programmeId)?.title ?? "", state: a.state }));
  const answer = (id: string, accept: boolean) => {
    const name = ready(links)?.find((l) => l.id === id)?.name ?? "";
    port.answerGuardian(id, accept).then(() => {
      links.reload();
      app.set({ toast: t(accept ? "acct.accepted" : "acct.declined", { name }) });
    }, failed);
  };
  return (
    <>
      <Account
        zone={school.zone}
        me={me}
        applications={applications}
        links={ready(links)}
        devices={ready(devices)}
        canDownload={canDownload}
        saving={saving}
        onSave={(name, language) => {
          setSaving(true);
          port
            .saveDetails(name, language)
            .then(async () => {
              await refresh();
              app.set({ toast: "acct.saved" });
            }, failed)
            .finally(() => setSaving(false));
        }}
        onAnswer={answer}
        onEnd={setEnding}
        onMoney={(tab) => go("money", tab)}
        onSignOutEverywhere={onSignOutEverywhere}
        onDownload={() => {
          void port.myData().then((file) => {
            const url = URL.createObjectURL(file.blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = file.filename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }, failed);
        }}
        onErase={() => setErasing(true)}
      />
      {ending !== null ? (
        <Sheet label="end-title" onClose={() => setEnding(null)}>
          <EndLink
            link={ending}
            sending={saving}
            onKeep={() => setEnding(null)}
            onEnd={() => {
              setSaving(true);
              port
                .endGuardian(ending.id)
                .then(() => {
                  links.reload();
                  app.set({ toast: t("acct.endDone", { name: ending.name }) });
                  setEnding(null);
                }, failed)
                .finally(() => setSaving(false));
            }}
          />
        </Sheet>
      ) : null}
      {erasing ? (
        <Sheet label="erase-title" onClose={() => setErasing(false)}>
          <Erase
            sending={saving}
            onKeep={() => setErasing(false)}
            onErase={() => {
              setSaving(true);
              port
                .forgetMe()
                .then(
                  async () => {
                    setErasing(false);
                    await refresh();
                    app.set({ toast: "acct.erased" });
                    go("home");
                  },
                  (e: unknown) => app.set({ toast: String((e as { code?: string }).code ?? "").includes("STEP_UP") ? "acct.freshSignIn" : "talk.notSent" }),
                )
                .finally(() => setSaving(false));
            }}
          />
        </Sheet>
      ) : null}
    </>
  );
}

export function MoneyRoute({ port, school, me, tab }: { port: LearnerPort; school: School; me: Me; tab: MoneyTab }) {
  const { t, locale } = useI18n();
  const purchases = useAsync(() => port.purchases(), [port]);
  const withdrawals = useAsync(() => port.withdrawals(), [port]);
  const invoices = useAsync(() => port.invoices(), [port]);
  const { mine, catalogue } = app.get();
  const [sending, setSending] = useState(false);
  const [sheet, setSheet] = useState<"cancel" | "change" | "withdraw" | null>(null);
  const [done, setDone] = useState<WithdrawalView | null>(null);
  const [leaving, setLeaving] = useState<OpenMembership | null>(null);
  if (purchases.status === "error") return <CantReach school={school.name} onRetry={purchases.reload} />;
  const bought = ready(purchases);
  if (bought === null) return <Loading />;
  const m = mine?.memberships[0] ?? null;
  const plan = m === null ? undefined : catalogue?.plans.find((p) => p.id === m.planId);
  const member: MemberCard | null =
    m === null
      ? null
      : {
          membership: m,
          planName: plan?.name ?? "",
          price: plan?.price ?? null,
          credits: plan?.credits ?? null,
          opened: (mine?.holdings ?? [])
            .filter((h) => h.way === "credit" && h.state !== "ended")
            .map((h) => ({ title: catalogue?.courses.find((c) => c.id === h.courseId)?.title ?? "", done: h.lessonsDone, of: h.lessonsOf })),
          plans: (catalogue?.plans ?? []).filter((p) => p.id !== m.planId && !partsPlan(p)).map((p) => ({ id: p.id, name: p.name, price: p.price })),
        };
  const act = (run: () => Promise<string | null>, ok: string, params?: Record<string, string>) => {
    setSending(true);
    run()
      .then(async (url) => {
        if (url !== null) {
          location.assign(url);
          return;
        }
        await refreshMine();
        setSheet(null);
        app.set({ toast: params === undefined ? ok : t(ok as never, params) });
      }, failed)
      .finally(() => setSending(false));
  };
  const ends = m?.cancelTakesAt ?? m?.paidThrough ?? null;
  const openMemberships = (mine?.memberships ?? []).flatMap((x): OpenMembership[] => {
    if (x.withdrawUntil === null) return [];
    const its = catalogue?.plans.find((p) => p.id === x.planId);
    // A recorded course in parts can be withdrawn from only while it is not opened (or its start was not asked): all back.
    return [{ id: x.id, planName: its?.name ?? "", until: x.withdrawUntil, back: x.renewalOnly ? "renewal" : its?.partsRecorded === true ? "all" : "days" }];
  });
  const open: PurchaseView[] = bought.filter((p) => p.withdrawUntil !== null);
  return (
    <>
      <Money
        zone={school.zone}
        currency={school.currency}
        school={school.name}
        name={me.name ?? ""}
        tab={tab}
        purchases={bought}
        withdrawals={ready(withdrawals) ?? []}
        member={member}
        openMemberships={openMemberships}
        invoices={invoices.status === "waiting" ? null : (ready(invoices) ?? [])}
        canWithdraw={partOffered("money", "withdraw", port.source)}
        sending={sending}
        onTab={(next) => go("money", next)}
        onCancel={() => setSheet("cancel")}
        onUndo={() => m !== null && act(() => port.undoCancel(m.id), "money.undone")}
        onChange={() => setSheet("change")}
        onCard={() => m !== null && act(() => port.manageCard(m.id, locale), "money.noService")}
        onWithdraw={() => {
          setDone(null);
          setSheet("withdraw");
        }}
        onWithdrawMembership={setLeaving}
      />
      {leaving !== null ? (
        <Sheet label="sheet-title" onClose={() => setLeaving(null)}>
          <WithdrawMembershipSheet
            membership={leaving}
            sending={sending}
            onKeep={() => setLeaving(null)}
            onWithdraw={() => {
              setSending(true);
              port
                .withdrawMembership(leaving.id)
                .then(
                  async () => {
                    await refreshMine();
                    setLeaving(null);
                    app.set({ toast: "money.memberWithdrawn" });
                  },
                  (error: unknown) => (error instanceof WithdrawRefused ? app.set({ toast: "money.memberWithdrawRefused" }) : failed()),
                )
                .finally(() => setSending(false));
            }}
          />
        </Sheet>
      ) : null}
      {sheet === "cancel" && member !== null && m !== null ? (
        <Sheet label="sheet-title" onClose={() => setSheet(null)}>
          <CancelSheet zone={school.zone} member={member} sending={sending} onKeep={() => setSheet(null)} onCancel={() => act(() => port.cancelMembership(m.id, locale), "money.cancelled", { day: ends === null ? "" : dayOf(locale, ends.length === 10 ? ends : zonedDay(ends, school.zone)) })} />
        </Sheet>
      ) : null}
      {sheet === "change" && member !== null && m !== null ? (
        <Sheet label="sheet-title" onClose={() => setSheet(null)}>
          <ChangeSheet zone={school.zone} currency={school.currency} member={member} sending={sending} onKeep={() => setSheet(null)} onChange={(planId) => act(() => port.changePlan(m.id, planId), "money.changed")} />
        </Sheet>
      ) : null}
      {sheet === "withdraw" ? (
        <Sheet label="sheet-title" onClose={() => setSheet(null)}>
          <WithdrawSteps
            zone={school.zone}
            currency={school.currency}
            name={me.name ?? ""}
            open={open}
            sending={sending}
            done={done}
            onClose={() => setSheet(null)}
            onSend={(p, name) => {
              setSending(true);
              port
                .withdraw(p.id, name, locale)
                .then(
                  (w) => {
                    setDone(w);
                    purchases.reload();
                    withdrawals.reload();
                    app.set({ toast: "money.withdrawn" });
                  },
                  (error: unknown) => (error instanceof WithdrawRefused ? app.set({ toast: "money.withdrawRefused" }) : failed()),
                )
                .finally(() => setSending(false));
            }}
          />
        </Sheet>
      ) : null}
    </>
  );
}

export function TeamRoute({ port, school }: { port: LearnerPort; school: School }) {
  const { t } = useI18n();
  const team = useAsync(() => port.team(), [port]);
  const [sending, setSending] = useState(false);
  if (team.status === "error") return <CantReach school={school.name} onRetry={team.reload} />;
  if (team.status === "waiting" || (team.status === "ready" && team.value === null)) return <NothingYet icon="users" title={t("menu.team")} text={t("team.none")} />;
  const view = ready(team);
  if (view === null) return <Loading />;
  const run = (p: Promise<void>, ok: string) => {
    setSending(true);
    p.then(() => {
      team.reload();
      app.set({ toast: ok });
    }, failed).finally(() => setSending(false));
  };
  return <Team zone={school.zone} team={view} sending={sending} onInvite={(email) => run(port.inviteSeat(email), "team.sent")} onRemove={(id, invite) => run(port.removeSeat(id), invite ? "team.cancelled" : "team.removed")} />;
}

export function ReferralsRoute({ port, school, me }: { port: LearnerPort; school: School; me: Me }) {
  const { t } = useI18n();
  const view = useAsync(() => port.referrals(), [port]);
  const [taxOpen, setTaxOpen] = useState(false);
  const [sending, setSending] = useState(false);
  if (view.status === "error") return <CantReach school={school.name} onRetry={view.reload} />;
  if (view.status === "ready" && view.value === null) return <NothingYet icon="link" title={t("ref.title")} text={t("ref.none")} />;
  const v = ready(view);
  if (v === null) return <Loading />;
  return (
    <Referrals
      zone={school.zone}
      currency={school.currency}
      name={me.name ?? ""}
      view={v}
      canTax={partOffered("referrals", "tax", port.source)}
      onCopy={() => void navigator.clipboard?.writeText(v.link).then(() => app.set({ toast: "ref.copied" }), failed)}
      onTax={() => setTaxOpen(true)}
      taxOpen={taxOpen}
      sending={sending}
      onSaveTax={(d) => {
        setSending(true);
        port
          .saveTax(d)
          .then(() => {
            setTaxOpen(false);
            view.reload();
            app.set({ toast: "ref.taxSaved" });
          }, failed)
          .finally(() => setSending(false));
      }}
    />
  );
}
