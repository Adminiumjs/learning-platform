/**
 * The staff shell (`staffShell`, `designs/plan-92/build/lib.mjs:234–248`): an aside with the school's mark and name,
 * "Staff", the menus by job with their group labels, and the person at the foot; each screen's header (its title, a
 * line under it, the context picker, its actions) and the dense main area. 236 px wide, 64 px under 1200 (icons with
 * their names as labels), none under 768, where a menu button opens it (DT16-5). Inside Adminium the dashboard's
 * sidebar holds the menu, so the aside is not drawn.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import "./staff.css";

import { useI18n } from "../i18n/index.tsx";
import type { StaffView } from "../surface-nav.ts";
import { GROUP_LABEL, menuFor } from "./nav.ts";
import { Avatar, Icon, IconBtn } from "./parts.tsx";
import type { StaffMe } from "./port.ts";
import { staff, useStaff } from "./state.ts";

export interface FrameProps {
  school: string;
  me: StaffMe;
  view: StaffView;
  go: (view: StaffView) => void;
  /** Which menu items have a screen (T15's appear as theirs are built). */
  built: (key: string) => boolean;
  embedded: boolean;
  theme: "light" | "dark";
  children: ReactNode;
}

export function Frame({ school, me, view, go, built, embedded, theme, children }: FrameProps) {
  const { t, locale, dir } = useI18n();
  const open = useStaff((s) => s.menuOpen);
  const groups = me.role === null ? [] : menuFor(me.role, built);
  return (
    <div className="lp staff" data-side="staff" data-theme={theme} data-embedded={embedded} dir={dir} lang={locale}>
      <aside className="s-aside" aria-label={t("staff.menu")} data-open={open} id="staff-menu">
        <div className="s-brand">
          <span className="s-logo" aria-hidden="true">
            <Icon name="layout-grid" size={17} />
          </span>
          <span className="s-name">
            <b>{school}</b>
            <span className="tiny">{t("staff.side")}</span>
          </span>
        </div>
        <nav className="s-nav">
          {groups.map(({ group, items }) => (
            <div key={group} className="s-nav">
              <div className="s-group">{t(GROUP_LABEL[group])}</div>
              <div className="s-sep" />
              {items.map((i) => {
                const label = t(i.label);
                return (
                  <a
                    key={i.key}
                    href={`#${i.key}`}
                    className="s-item"
                    title={label}
                    aria-current={i.key === (view === "setup" ? "settings" : view) ? "page" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      go(i.key as StaffView);
                    }}
                  >
                    <Icon name={i.icon} size={17} />
                    <span>{label}</span>
                  </a>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="s-me">
          <Avatar name={me.name} size={30} />
          <span className="s-name">
            <b>{me.name}</b>
            <span className="tiny">{me.roleName}</span>
          </span>
        </div>
      </aside>
      <div className="s-body">
        {/* LA23: a staff role needs a second factor; until it is set up the role grants nothing, so say what to do. */}
        {me.secondFactorNeeded === true ? (
          <p className="note t-warn" role="alert" style={{ margin: 16 }}>
            {t("staff.secondFactor")}{" "}
            <a href="/account/security" target="_top">
              {t("staff.secondFactorLink")}
            </a>
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export interface PickerProps<K extends string> {
  label: string;
  value: K;
  options: { key: K; label: string }[];
  onPick: (key: K) => void;
}

/** The context picker (the header's layers button): the term, the year, the plan a screen is about. */
export function Picker<K extends string>({ label, value, options, onPick }: PickerProps<K>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const shown = options.find((o) => o.key === value)?.label ?? "";
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("mousedown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("mousedown", close);
    };
  }, [open]);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className="btn btn-sm" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${shown}`} onClick={() => setOpen(!open)}>
        <Icon name="layers" size={15} />
        <span>{shown}</span>
        <Icon name="chevron-down" size={15} />
      </button>
      {open ? (
        <ul role="listbox" aria-label={label} className="card" style={{ position: "absolute", insetInlineStart: 0, top: "calc(100% + 6px)", zIndex: 30, minWidth: 220, padding: 6, listStyle: "none", margin: 0 }}>
          {options.map((o) => (
            <li
              key={o.key}
              role="option"
              aria-selected={o.key === value}
              tabIndex={0}
              className="s-item"
              style={{ cursor: "pointer", ...(o.key === value ? { color: "var(--accent)", fontWeight: 800 } : {}) }}
              onClick={() => {
                onPick(o.key);
                setOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onPick(o.key);
                  setOpen(false);
                }
              }}
            >
              {o.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** A screen: its header (title, line under it, picker, actions) and its dense main area. */
export function Page({ title, sub, picker, actions, children }: { title: ReactNode; sub?: ReactNode; picker?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const open = useStaff((s) => s.menuOpen);
  return (
    <>
      <header className="s-head">
        <span className="s-menu-btn">
          <IconBtn icon="menu" label={t("staff.menu")} aria-expanded={open} aria-controls="staff-menu" onClick={() => staff.set({ menuOpen: !open })} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h1 className="h2">{title}</h1>
          {sub !== undefined ? (
            <div className="tiny" style={{ marginTop: 2 }}>
              {sub}
            </div>
          ) : null}
        </div>
        {picker}
        <span style={{ flex: 1 }} />
        {actions}
      </header>
      <main id="main" className="s-main dense">
        {children}
      </main>
    </>
  );
}
