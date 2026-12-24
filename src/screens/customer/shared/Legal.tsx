/**
 * P8 C the legal pages and D the privacy lines. A legal page is the owner's
 * own text (Adminium's legal texts; accessibility a legal kind of its own, LA14), drawn from
 * its small Markdown as text nodes, never as HTML, and never translated: in
 * another language than the reader's it says so (C-ar). The withdrawal page
 * ends with the online ways to withdraw and to cancel. An
 * empty page has no link (P8 B); the owner's preview shows it empty
 * (C-acc-empty).
 */
import { parse, type Block, type Inline } from "@adminiumjs/legal-kit";
import { createContext, useContext, type ReactNode } from "react";

import { Btn, Icon, Mono } from "../../../components/ui.tsx";
import { LEGAL_KINDS, type LegalKind, type LegalShelf } from "../../../data/port.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";

export const LEGAL_TITLE: Record<LegalKind, MessageKey> = {
  notice: "legal.notice",
  privacy: "legal.privacy",
  terms: "legal.terms",
  withdrawal: "legal.withdrawal",
  accessibility: "legal.accessibility",
};

/** "1 October 2026" in the reader's language (a legal version's date, P8 C): day first in English, as the comps. */
const longDate = (locale: string, iso: string) => {
  const d = new Date(iso);
  if (locale.toLowerCase().startsWith("en")) return `${String(d.getUTCDate())} ${new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(d)} ${String(d.getUTCFullYear())}`;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
};

const base = (tag: string) => tag.toLowerCase().split("-")[0]!;

function Words({ line }: { line: Inline[] }) {
  return (
    <>
      {line.map((x, i) =>
        x.kind === "link" ? (
          <a key={i} href={x.href} rel="noopener noreferrer">
            {x.text}
          </a>
        ) : (
          <span key={i}>{x.text}</span>
        ),
      )}
    </>
  );
}

function BlockOf({ b }: { b: Block }) {
  if (b.kind === "heading") return b.level === 1 ? <h2 className="h3">{b.text}</h2> : <h2 className="legal-h">{b.text}</h2>;
  if (b.kind === "para")
    return (
      <p>
        <Words line={b.text} />
      </p>
    );
  const items = b.items.map((it, i) => (
    <li key={i}>
      <Words line={it} />
    </li>
  ));
  return b.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
}

/** C-terms, C-privacy, C-withdrawal, C-accessibility, C-ar: one page of the owner's. */
export function LegalPage({ kind, shelf, onWithdraw, onCancel }: { kind: LegalKind; shelf: LegalShelf; onWithdraw?: () => void; onCancel?: () => void }) {
  const { t, locale } = useI18n();
  const text = shelf.texts[kind];
  if (text === undefined) return null;
  const foreign = text.language !== null && base(text.language) !== base(locale);
  const langName = foreign ? (new Intl.DisplayNames([locale], { type: "language" }).of(base(text.language!)) ?? text.language!) : "";
  return (
    <article className="legal col">
      <h1 className="h1">{t(LEGAL_TITLE[kind])}</h1>
      {shelf.version !== null && shelf.publishedAt !== null ? (
        <p className="tiny legal-v">
          <Mono>{t("legal.version", { n: String(shelf.version), on: longDate(locale, shelf.publishedAt) })}</Mono>
        </p>
      ) : null}
      {foreign ? (
        <div className="legal-lang tiny" role="note">
          <Icon name="languages" size={16} />
          <span>{t("legal.notTranslated", { language: langName })}</span>
        </div>
      ) : null}
      <div className="legal-body" lang={text.language ?? undefined} dir="auto">
        {parse(text.body).map((b, i) => (
          <BlockOf key={i} b={b} />
        ))}
      </div>
      {kind === "withdrawal" && onWithdraw !== undefined ? (
        <section className="card pad col legal-act" aria-labelledby="legal-wd">
          <h2 id="legal-wd" className="h3">
            {t("legal.withdrawOnline")}
          </h2>
          <p className="tiny">{t("legal.withdrawOnlineSub")}</p>
          <Btn kind="primary" className="wide" onClick={onWithdraw}>
            {t("legal.withdrawButton")}
          </Btn>
          {onCancel !== undefined ? (
            <Btn className="wide" onClick={onCancel}>
              {t("leave.cancel")}
            </Btn>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}

/** C-acc-empty: an empty legal page as the owner sees it in the preview; customers have no link to it (P8 B). */
export function LegalEmpty({ kind, studio }: { kind: LegalKind; studio: string | null }) {
  const { t } = useI18n();
  return (
    <article className="legal col">
      <span className="chip t-warn" style={{ alignSelf: "flex-start" }}>
        <Icon name="eye" size={14} />
        {t("legal.previewChip")}
      </span>
      <h1 className="h1">{t(LEGAL_TITLE[kind])}</h1>
      <div className="note t-n" role="note">
        <Icon name="file-text" size={17} />
        <div>
          <b>{t("legal.emptyTitle")}</b> {t("legal.emptySub")}
        </div>
      </div>
      {studio !== null ? (
        <a className="btn wide" href={studio} target="_blank" rel="noopener noreferrer">
          <Icon name="external-link" size={16} />
          {t("legal.openStudio")}
        </a>
      ) : null}
    </article>
  );
}

/** The pages the band links to (written, and offered on this build) and how to open one: set once by the app. */
export const LegalLinks = createContext<{ kinds: readonly LegalKind[]; open: (kind: LegalKind) => void }>({ kinds: LEGAL_KINDS, open: () => undefined });

/** D a privacy line under a form that takes personal data: what is kept and why, and the Privacy page when it is written. */
export function PrivacyLine({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const links = useContext(LegalLinks);
  return (
    <span className="privacy-line tiny">
      <Icon name="shield" size={14} />
      <span>
        {children}
        {links.kinds.includes("privacy") ? (
          <>
            {" "}
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                links.open("privacy");
              }}
            >
              {t("legal.privacy")}
            </a>
          </>
        ) : null}
      </span>
    </span>
  );
}

/** D, S23 a visitor from an affiliate's link: the cookie only with their yes; the sale counts in this visit either way. */
export function ReferralConsent({ school, name, onAllow, onRefuse }: { school: string; name: string; onAllow: () => void; onRefuse: () => void }) {
  const { t } = useI18n();
  return (
    <section className="card pad col consent" aria-label={t("legal.consentLabel")}>
      <p>{t("legal.consent", { school, name })}</p>
      <div className="row">
        <Btn kind="primary" small onClick={onAllow}>
          {t("legal.consentAllow")}
        </Btn>
        <Btn small onClick={onRefuse}>
          {t("legal.consentNo")}
        </Btn>
      </div>
      <PrivacyLine>{t("legal.consentLine", { name })}</PrivacyLine>
    </section>
  );
}
