/**
 * P1 F Help: the app's own answers to the questions a learner asks first,
 * each opened in place. The app's words (translated), not the school's: where
 * an answer turns on the school's own rules it points to the page that holds
 * them (Terms, Withdrawal).
 */
import { Icon } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";

export const HELP: readonly { q: MessageKey; a: MessageKey }[] = [
  { q: "help.creditsQ", a: "help.creditsA" },
  { q: "help.withdrawQ", a: "help.withdrawA" },
  { q: "help.signInQ", a: "help.signInA" },
  { q: "help.guardianQ", a: "help.guardianA" },
  { q: "help.certificateQ", a: "help.certificateA" },
];

export function Help({ open = null }: { open?: number | null }) {
  const { t } = useI18n();
  return (
    <article className="legal col">
      <h1 className="h1">{t("help.title")}</h1>
      <div className="card help-list">
        {HELP.map((h, i) => (
          <details key={h.q} className="help-item" open={open === i}>
            <summary>
              <span className="grow">{t(h.q)}</span>
              <Icon name="chevron-right" size={18} className="help-chev" />
            </summary>
            <p>{t(h.a)}</p>
          </details>
        ))}
      </div>
    </article>
  );
}
