/**
 * The staff side: T16 draws its shell (the context picker, menus by job) and
 * its screens, T15 the teachers'. Until then one honest line.
 */
import { useI18n } from "../i18n/index.tsx";

export function StaffApp() {
  const { t, locale, dir } = useI18n();
  return (
    <div className="lp" data-side="staff" dir={dir} lang={locale}>
      <main id="main" className="shell-main">
        <p className="sub">{t("staff.building")}</p>
      </main>
    </div>
  );
}
