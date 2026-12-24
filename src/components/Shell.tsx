/**
 * The student's shell (comps P1 A-shell; `studentShell` in lib.mjs): the
 * school's mark and name, the menus by shape, search, language, the avatar's
 * Account menu, the phone's tab bar under 768 px, and the footer with the legal
 * band, on every desktop page and on phones for visitors; a signed-in learner's
 * phone keeps the legal links in the Account menu (DP92-8).
 */
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { LANGUAGES, matchLanguage, NATIVE, setLanguage } from "../i18n/locale.ts";

import { ACCOUNT_ITEMS, menuItems, type MenuShape } from "../app/menus.ts";
import { maskEmail } from "../screens/customer/signInFlow.ts";
import type { School } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { LEGAL_TITLE, LegalLinks } from "../screens/customer/shared/Legal.tsx";
import type { CustomerView } from "../surface-nav.ts";
import { Avatar, Icon } from "./ui.tsx";

/** The two pages the law wants easy to find, by their links' words. */
const LEAVING = [
  { view: "withdraw", label: "leave.withdraw" },
  { view: "cancel", label: "leave.cancel" },
] as const;

export interface ShellProps {
  school: School;
  shape: MenuShape;
  /** The menu item on show (its id). */
  active: string | null;
  /** The signed-in person's name; null for a visitor. */
  who: string | null;
  /** Their address, shown cut under their name in the Account menu ("a…@example.com"). */
  email?: string | null;
  isOffered: (view: CustomerView) => boolean;
  go: (view: CustomerView) => void;
  onSignIn: () => void;
  onSignOutEverywhere: () => void;
  /** Draw every menu item, built or not (the gallery's comp check). */
  allItems?: boolean;
  /** Start with the Account menu open (the gallery's A-shell board). */
  menuOpen?: boolean;
  /** The courses search: what it holds, and a change to it (S1 lists the matches). */
  query?: string;
  onSearch?: (q: string) => void;
  children: ReactNode;
}

export function Shell({ school, shape, active, who, email = null, isOffered, go, onSignIn, onSignOutEverywhere, allItems = false, menuOpen = false, query = "", onSearch, children }: ShellProps) {
  const { t, locale } = useI18n();
  const items = menuItems(shape, isOffered, allItems);
  const [open, setOpen] = useState(menuOpen);
  const legal = useContext(LegalLinks);
  const menuRef = useRef<HTMLDivElement>(null);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!langOpen) return;
    const close = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !langRef.current?.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("mousedown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("mousedown", close);
    };
  }, [langOpen]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("mousedown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("mousedown", close);
    };
  }, [open]);
  const link = (i: (typeof items)[number], cls?: string) => (
    <a
      key={i.id}
      href="#"
      className={cls}
      aria-current={i.id === active ? "page" : undefined}
      onClick={(e) => {
        e.preventDefault();
        if (i.view !== null) go(i.view);
      }}
    >
      <Icon name={i.icon} size={cls === "tab" ? 20 : 17} />
      {t(i.labelKey)}
    </a>
  );
  // Withdraw and cancel, beside the legal links: on every page, for a visitor and for somebody signed in.
  const leaving = (cls?: string) =>
    LEAVING.filter((x) => isOffered(x.view)).map((x) => (
      <a
        key={x.view}
        className={cls}
        href="#"
        onClick={(e) => {
          e.preventDefault();
          setOpen(false);
          go(x.view);
        }}
      >
        {t(x.label)}
      </a>
    ));
  const lang = locale.split("-")[0]!.toUpperCase();
  return (
    <>
      <a className="btn btn-sm skip" href="#main">
        {t("shell.skip")}
      </a>
      <header data-slot="header" className="shell-head">
        <a
          href="#"
          className="brand"
          aria-label={t("shell.home", { school: school.name })}
          onClick={(e) => {
            e.preventDefault();
            go("home");
          }}
        >
          <span className="mark" aria-hidden="true">
            <Icon name="layout-grid" size={17} />
          </span>
          <span>{school.name}</span>
        </a>
        {items.length > 0 ? (
          <nav className="menu" aria-label={t("shell.main")}>
            {items.map((i) => link(i))}
          </nav>
        ) : null}
        <span style={{ flex: 1 }} />
        <div role="search" className="search">
          <Icon name="search" size={16} />
          <input type="search" className="in" aria-label={t("shell.search")} placeholder={t("shell.search")} value={query} onChange={(e) => onSearch?.(e.target.value)} />
        </div>
        <div ref={langRef}>
          <button type="button" className="btn btn-q btn-sm lang" aria-expanded={langOpen} aria-controls="lang-menu" aria-label={t("shell.language", { name: NATIVE[matchLanguage(locale) ?? "en-US"] })} onClick={() => setLangOpen((o) => !o)}>
            <Icon name="globe" size={16} />
            <span>{lang}</span>
          </button>
          {langOpen ? (
            // The eight languages, each in its own words; the choice is kept in this browser (T17).
            <div id="lang-menu" role="group" aria-label={t("shell.languages")} className="dlg acct-menu">
              {LANGUAGES.map((l) => (
                <button
                  key={l}
                  type="button"
                  className="acct-item"
                  lang={l}
                  dir={l === "ar-EG" ? "rtl" : "ltr"}
                  aria-current={l === locale ? "true" : undefined}
                  onClick={() => {
                    setLanguage(l, true);
                    setLangOpen(false);
                  }}
                >
                  {l === locale ? <Icon name="check" size={16} /> : <span style={{ width: 16 }} />}
                  {NATIVE[l]}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {who !== null ? (
          <div ref={menuRef}>
            <button type="button" className="avatar-btn" aria-label={t("shell.account", { name: who })} aria-expanded={open} aria-controls="acct-menu" onClick={() => setOpen((o) => !o)}>
              <Avatar name={who} size={34} />
            </button>
            {open ? (
              <div id="acct-menu" role="group" aria-label={t("menu.account")} className="dlg acct-menu">
                <div className="row" style={{ padding: 8 }}>
                  <Avatar name={who} size={34} />
                  <span>
                    <b>{who}</b>
                    {email !== null ? (
                      <>
                        <br />
                        <span className="tiny">{maskEmail(email)}</span>
                      </>
                    ) : null}
                  </span>
                </div>
                <div className="sep" />
                {ACCOUNT_ITEMS.filter((i) => allItems || (i.view !== null && isOffered(i.view))).map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    className="acct-item"
                    onClick={() => {
                      setOpen(false);
                      if (i.view !== null) go(i.view);
                    }}
                  >
                    <Icon name={i.icon} size={17} />
                    {t(i.labelKey)}
                  </button>
                ))}
                <button
                  type="button"
                  className="acct-item"
                  onClick={() => {
                    setOpen(false);
                    onSignOutEverywhere();
                  }}
                >
                  <Icon name="log-out" size={17} />
                  {t("menu.signOutEverywhere")}
                </button>
                <div className="sep phone-only" />
                <nav aria-label={t("legal.band")} className="phone-only col" style={{ gap: 0 }}>
                  {legal.kinds.map((k) => (
                    <a
                      key={k} className="acct-item"
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        setOpen(false);
                        legal.open(k);
                      }}
                    >
                      {t(LEGAL_TITLE[k])}
                    </a>
                  ))}
                  {leaving("acct-item")}
                </nav>
              </div>
            ) : null}
          </div>
        ) : (
          <button type="button" className="btn btn-sm" onClick={onSignIn}>
            {t("shell.signIn")}
          </button>
        )}
      </header>
      {school.announcement !== null ? (
        // P8 A: the school's one line, drawn by the page in the look's tokens (a slot a skin may fill).
        <div data-slot="announcement" className="shell-ann" role="note">
          <Icon name="megaphone" size={15} />
          <span dir="auto">{school.announcement}</span>
        </div>
      ) : null}
      <main id="main" className="shell-main" tabIndex={-1}>
        {children}
      </main>
      <footer data-slot="footer" className="shell-foot">
        <span>{school.address}</span>
        <span style={{ flex: 1 }} />
        <nav aria-label={t("legal.band")} className="row wrap" style={{ gap: 18 }}>
          {legal.kinds.map((k) => (
            <a
              key={k}
              href="#"
              onClick={(e) => {
                e.preventDefault();
                setOpen(false);
                legal.open(k);
              }}
            >
              {t(LEGAL_TITLE[k])}
            </a>
          ))}
          {leaving()}
        </nav>
      </footer>
      {items.length > 0 ? (
        <nav className="tabbar" aria-label={t("shell.main")}>
          {items.map((i) => link(i, "tab"))}
        </nav>
      ) : null}
    </>
  );
}
