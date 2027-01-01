/** No term yet: where terms are added, with a link for a role that adds them. They live on Adminium's own page. */
import { Note } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import type { StaffPort } from "../../staff/port.ts";

/** Adminium's page over the terms (`src/manifest/pages.ts`). */
export const TERMS_PAGE = "/p/lp-terms";

export function NoTerms({ port }: { port: Pick<StaffPort, "me"> }) {
  const { t } = useI18n();
  const adds = port.me().can("terms", "create");
  return (
    <div className="col" style={{ gap: 12, alignItems: "flex-start" }}>
      <Note>
        {t("o8.noTerms")}
        {adds ? null : <> {t("o8.askTerms")}</>}
      </Note>
      {adds ? (
        <a className="btn btn-sm" href={TERMS_PAGE} target="_top">
          {t("o8.openTerms")}
        </a>
      ) : null}
    </div>
  );
}
