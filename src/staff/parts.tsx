/**
 * The parts the staff screens are drawn from, one to one with the comps' helpers (`designs/plan-92/build/lib.mjs`):
 * `chip`, `btn`, `ibtn`, `note`, `tabs`, `table`, `toast`, `sheet`, `dialog`, the `.kpi` card, the small-group rule.
 * They draw the staff icon map (`icons.ts`), so the staff bundle never carries the customer side's.
 */
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

import { useI18n } from "../i18n/index.tsx";
import { Mono } from "../components/ui.tsx";
import { STAFF_ICONS, type StaffIconName } from "./icons.ts";

export { Avatar, Field, Mono } from "../components/ui.tsx";

export type Tone = "t-pos" | "t-warn" | "t-danger" | "t-info" | "t-acc" | "t-n";

export function Icon({ name, size = 16, style, className }: { name: StaffIconName; size?: number; style?: CSSProperties; className?: string }) {
  const Glyph = STAFF_ICONS[name];
  return <Glyph size={size} strokeWidth={2} aria-hidden="true" className={className} style={{ flexShrink: 0, display: "block", ...style }} />;
}

type BtnKind = "primary" | "danger" | "quiet" | "plain";
const KIND: Record<BtnKind, string> = { primary: "btn-p", danger: "btn-d", quiet: "btn-q", plain: "" };

export function Btn({ kind = "plain", small = false, icon, children, className = "", type = "button", ...rest }: { kind?: BtnKind; small?: boolean; icon?: StaffIconName; children?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={`btn ${KIND[kind]} ${small ? "btn-sm" : ""} ${className}`.trim()} {...rest}>
      {icon !== undefined ? <Icon name={icon} size={16} /> : null}
      {children !== undefined ? <span>{children}</span> : null}
    </button>
  );
}

export function IconBtn({ icon, label, kind = "plain", ...rest }: { icon: StaffIconName; label: string; kind?: BtnKind } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`btn ${KIND[kind]}`.trim()} aria-label={label} style={{ padding: 0, width: "var(--hit)" }} {...rest}>
      <Icon name={icon} size={17} />
    </button>
  );
}

export const Chip = ({ tone = "t-n", icon, children }: { tone?: Tone; icon?: StaffIconName; children: ReactNode }) => (
  <span className={`chip ${tone}`}>
    {icon !== undefined ? <Icon name={icon} size={13} /> : null}
    {children}
  </span>
);

export function Note({ tone = "t-info", icon = "info", children, staff = false }: { tone?: Tone; icon?: StaffIconName; children: ReactNode; staff?: boolean }) {
  return (
    <div className={`note ${staff ? "staffnote" : tone}`} role="note">
      <Icon name={icon} size={17} />
      <div>{children}</div>
    </div>
  );
}

/** A card with its heading and what sits at the heading's end (the comps' `card` + `h3`). */
export function Card({ title, right, children, style }: { title?: ReactNode; right?: ReactNode; children: ReactNode; style?: CSSProperties }) {
  return (
    <section className="s-card" style={style}>
      {title !== undefined ? (
        <div className="row wrap">
          <h2 className="h3 grow" style={{ flexBasis: "auto" }}>
            {title}
          </h2>
          {right}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A figure card (`.kpi`): what it counts, the figure in mono, and a line under it. */
export const Kpi = ({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) => (
  <div className="card kpi">
    <span className="tiny">{label}</span>
    <b>{value}</b>
    {sub !== undefined ? <span className="tiny">{sub}</span> : null}
  </div>
);

/** A count of people under 5 is never shown (plan 92 D33): "fewer than 5". */
export function Small({ n }: { n: number }) {
  const { t } = useI18n();
  return n < 5 ? <span className="tiny">{t("staff.fewerThan5")}</span> : <Mono>{n}</Mono>;
}

/** The comps' `table`: a header row, and each cell `dir="auto"` so a name in another script reads its own way. */
export function Table({ cols, rows, label, boxed = false, rowKey }: { cols: ReactNode[]; rows: ReactNode[][]; label?: string; boxed?: boolean; rowKey?: (i: number) => string | number }) {
  return (
    <div className={`tbl-box${boxed ? " boxed" : ""}`}>
      <table className="tbl" aria-label={label}>
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th key={i} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey?.(i) ?? i}>
              {r.map((c, j) => (
                <td key={j} dir="auto">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Tabs (`tabs`): one tab stop, arrows move between them, Home and End jump. */
export function Tabs<K extends string>({ tabs, selected, onSelect, label }: { tabs: { key: K; label: ReactNode }[]; selected: K; onSelect: (key: K) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, i: number) => {
    const rtl = (e.currentTarget as HTMLElement).closest("[dir]")?.getAttribute("dir") === "rtl";
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key];
    const to = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : step !== undefined ? (i + step + tabs.length) % tabs.length : null;
    if (to === null) return;
    e.preventDefault();
    onSelect(tabs[to]!.key);
    refs.current[to]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, i) => (
        <button
          key={tab.key}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="tab"
          className="tab"
          aria-selected={tab.key === selected}
          tabIndex={tab.key === selected ? 0 : -1}
          onClick={() => onSelect(tab.key)}
          onKeyDown={(e) => move(e, i)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/** Keeps the keyboard inside an open dialog and closes it on Escape; gives focus back when it closes. */
function useModal(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const box = ref.current;
    const first = box?.querySelector<HTMLElement>("[data-autofocus]") ?? box?.querySelector<HTMLElement>("input, select, textarea, button:not([aria-label])") ?? box;
    first?.focus();
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || box === null) return;
      const all = [...box.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex='0']")];
      if (all.length === 0) return;
      const [a, z] = [all[0]!, all[all.length - 1]!];
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      before?.focus?.();
    };
  }, [onClose]);
  return ref;
}

/** A centred dialog (`dialog`). */
export function Dialog({ title, children, foot, onClose, width = 520 }: { title: ReactNode; children: ReactNode; foot?: ReactNode; onClose: () => void; width?: number }) {
  const { t } = useI18n();
  const id = useId();
  const ref = useModal(onClose);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className="dlg" style={{ width }} tabIndex={-1}>
        <div className="row" style={{ padding: "18px 20px 6px" }}>
          <h2 className="h2 grow" id={id}>
            {title}
          </h2>
          <IconBtn icon="x" label={t("common.close")} kind="quiet" onClick={onClose} />
        </div>
        <div className="col" style={{ padding: "8px 20px 18px", gap: 14 }}>
          {children}
        </div>
        {foot !== undefined ? (
          <div className="row" style={{ padding: "14px 20px", borderTop: "1px solid var(--border)", justifyContent: "flex-end" }}>
            {foot}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** A side sheet (`sheet`), at the inline end. */
export function Sheet({ title, children, foot, onClose, width = 460 }: { title: ReactNode; children: ReactNode; foot?: ReactNode; onClose: () => void; width?: number }) {
  const { t } = useI18n();
  const id = useId();
  const ref = useModal(onClose);
  return (
    <div className="scrim-side" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className="dlg" tabIndex={-1} style={{ width: `min(${width}px, 100vw)`, borderRadius: 0, borderInlineEnd: "none", height: "100%", display: "flex", flexDirection: "column" }}>
        <div className="row" style={{ padding: "18px 20px", borderBottom: "1px solid var(--border)" }}>
          <h2 className="h2 grow" id={id}>
            {title}
          </h2>
          <IconBtn icon="x" label={t("common.close")} kind="quiet" onClick={onClose} />
        </div>
        <div className="col" style={{ padding: 20, gap: 16, flex: 1, overflow: "auto" }}>
          {children}
        </div>
        {foot !== undefined ? (
          <div className="row" style={{ padding: "14px 20px", borderTop: "1px solid var(--border)", justifyContent: "flex-end" }}>
            {foot}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The two-step confirm (CD204): what will happen, in the school's words, then a confirm button that is the only way
 * on. With `typed`, the button waits until the person types that word (O7's "Type TEEN B1 to publish").
 */
export function Confirm({ title, children, confirm, danger = false, typed, busy = false, error, onConfirm, onCancel }: { title: ReactNode; children: ReactNode; confirm: string; danger?: boolean; typed?: string; busy?: boolean; error?: string | null; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [word, setWord] = useState("");
  const id = useId();
  const ready = typed === undefined || word.trim() === typed;
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      foot={
        <>
          <Btn onClick={onCancel}>{t("staff.cancel")}</Btn>
          <Btn kind={danger ? "danger" : "primary"} disabled={!ready || busy} aria-disabled={!ready || busy} onClick={onConfirm}>
            {confirm}
          </Btn>
        </>
      }
    >
      {children}
      {typed !== undefined ? (
        <div className="fld">
          <label className="lbl" htmlFor={id}>
            {t("staff.typeToConfirm", { word: typed })}
          </label>
          <input id={id} className="in" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} data-autofocus />
        </div>
      ) : null}
      {error ? (
        <Note tone="t-danger" icon="circle-alert">
          {error}
        </Note>
      ) : null}
    </Dialog>
  );
}

/** The toast (`toast`), with Undo when the change can be taken back (CD205): it stays 8 seconds, then goes. */
export function Toast({ text, undo, onDone }: { text: ReactNode; undo?: () => void; onDone: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    const id = setTimeout(onDone, undo !== undefined ? 8000 : 4000);
    return () => clearTimeout(id);
  }, [onDone, undo]);
  return (
    <div role="status" className="toast">
      <Icon name="circle-check" size={16} />
      <span>{text}</span>
      {undo !== undefined ? (
        <button
          type="button"
          onClick={() => {
            undo();
            onDone();
          }}
        >
          {t("staff.undo")}
        </button>
      ) : null}
    </div>
  );
}

/**
 * A part whose door waits on a change not built yet (DT16-4): on a live install it says so and never shows the
 * sample's figures; the reasons are the plan's asks (`STAFF_WAIT_REASONS`).
 */
export function NotYet({ what }: { what: ReactNode }) {
  const { t } = useI18n();
  return (
    <Note tone="t-n" icon="circle-alert">
      <b>{what}</b> {t("staff.notYet")}
    </Note>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="row" aria-busy="true" style={{ justifyContent: "center", padding: 40, color: "var(--fg-muted)" }}>
      <Icon name="loader-circle" size={22} className="spin" />
      <span>{t("common.loading")}</span>
    </div>
  );
}

/** A screen's load failed: what happened and Try again. */
export function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="col" style={{ alignItems: "flex-start" }}>
      <Note tone="t-danger" icon="circle-alert">
        {message}
      </Note>
      <Btn small icon="refresh-cw" onClick={onRetry}>
        {t("common.tryAgain")}
      </Btn>
    </div>
  );
}

/** A screen's own file did not load, or it broke while drawing: said, with the page to load again (`Catch`). */
export function ScreenFailed() {
  const { t } = useI18n();
  return (
    <div className="col" role="alert" style={{ alignItems: "flex-start", padding: 24 }}>
      <Note tone="t-warn" icon="circle-alert">
        {t("staff.screenFailed")}
      </Note>
      <Btn small icon="refresh-cw" onClick={() => location.reload()}>
        {t("staff.loadAgain")}
      </Btn>
    </div>
  );
}
