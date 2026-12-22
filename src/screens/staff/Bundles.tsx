/**
 * O1's bundle editor (plan 92 §4.6, D12, D59; comp P4 O1's "Bundles" card, `designs/plan-92/build/p4.mjs:19`): a new
 * bundle, its courses, its price with the saving against one by one, a price cut with the lowest of the 30 days
 * before (D59), and ending it (never deleting: buyers keep their courses). The head and the owner write offers.
 * The rule is `lib/bundles.ts`. Map: `workplan/92-t18/5-bundles.md`.
 */
import { useId, useState } from "react";

import { useI18n, type T } from "../../i18n/index.tsx";
import { bundleProblem, priceMove, savingOf, sumOf, type BundleProblem } from "../../lib/bundles.ts";
import { fmtMoney } from "../../staff/format.ts";
import { Btn, Confirm, Dialog, Field, Mono, Note } from "../../staff/parts.tsx";
import type { Row, StaffPort } from "../../staff/port.ts";
import { say } from "../../staff/state.ts";

export interface BundleData {
  courses: Row[];
  offers: Row[];
  offerCourses: Row[];
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const same = (a: unknown, b: unknown) => str(a) === str(b);

/** A course's own price: its single offer on sale (or a draft), not a bundle and not seats. */
export const ownPrice = (d: BundleData, courseId: unknown): number | null => {
  const o = d.offers.find((x) => same(x["course_id"], courseId) && x["bundle"] !== true && x["seats"] !== true && x["state"] !== "ended");
  return o === undefined ? null : num(o["price"]);
};

export const coursesOf = (d: BundleData, offerId: unknown) => d.offerCourses.filter((oc) => same(oc["offer_id"], offerId)).map((oc) => str(oc["course_id"]));

export function bundleWords(p: BundleProblem, d: BundleData, currency: string, t: T): string {
  if (p.kind === "title") return t("bun.p.title");
  if (p.kind === "courses") return t("bun.p.courses");
  if (p.kind === "not_sold") return t("bun.p.notSold", { title: str(d.courses.find((c) => same(c["id"], p.courseId))?.["title"]) });
  if (p.kind === "price") return t("bun.p.price");
  return t("bun.p.noSaving", { sum: fmtMoney(p.sum, currency) });
}

export interface BundleInputText {
  title: string;
  courseIds: string[];
  price: string;
}

/**
 * Save a bundle: a new one as a draft offer with its courses; a changed one's title, courses and price, a cut with
 * the lowest of the 30 days before (D59).
 */
export async function saveBundle(port: StaffPort, d: BundleData, offer: Row | null, v: BundleInputText, at: string, t: T): Promise<Row> {
  const price = Number(v.price.replace(",", "."));
  const input = { title: v.title.trim(), courseIds: [...new Set(v.courseIds)], price };
  const problem = bundleProblem(input, (c) => ownPrice(d, c));
  if (problem !== null) throw new Error(bundleWords(problem, d, port.currency(), t));
  // The kind picks the withdrawal text (D12): one kind when its courses share it, mixed otherwise.
  const kind = (() => {
    const kinds = new Set(input.courseIds.map((c) => str(d.courses.find((x) => same(x["id"], c))?.["kind"])));
    const only = kinds.size === 1 ? [...kinds][0]! : "mixed";
    return ["recorded", "live_online", "in_person"].includes(only) ? only : "mixed";
  })();
  if (offer === null) {
    const row = await port.create("offers", { title: input.title.slice(0, 140), bundle: true, kind, price, price_since: at, state: "draft" });
    for (const c of input.courseIds) await port.create("offer_courses", { offer_id: row["id"], course_id: d.courses.find((x) => same(x["id"], c))?.["id"] ?? c });
    return row;
  }
  const had = coursesOf(d, offer["id"]);
  for (const oc of d.offerCourses.filter((x) => same(x["offer_id"], offer["id"]) && !input.courseIds.includes(str(x["course_id"])))) await port.remove("offer_courses", oc["id"]);
  for (const c of input.courseIds.filter((c) => !had.includes(c))) await port.create("offer_courses", { offer_id: offer["id"], course_id: d.courses.find((x) => same(x["id"], c))?.["id"] ?? c });
  const was = num(offer["price"]) ?? 0;
  const patch: Row = { title: input.title.slice(0, 140), ...(kind === str(offer["kind"]) ? {} : { kind }) };
  if (price !== was) Object.assign(patch, priceMove({ price: was, lowest30: num(offer["lowest_30d"]), since: offer["price_since"] ? str(offer["price_since"]) : null }, price, at));
  return port.update("offers", offer["id"], patch);
}

/**
 * End a bundle: it leaves the shop; buyers keep their courses. A draft was never sold, and a draft cannot end
 * (`states.ts`): it is deleted with its course links instead. Answers the ended row, or null for a deleted draft.
 */
export async function endBundle(port: StaffPort, offer: Row, offerCourses: readonly Row[] = []): Promise<Row | null> {
  if (offer["state"] === "draft") {
    for (const oc of offerCourses.filter((x) => same(x["offer_id"], offer["id"]))) await port.remove("offer_courses", oc["id"]);
    await port.remove("offers", offer["id"]);
    return null;
  }
  return port.update("offers", offer["id"], { state: "ended", on_sale_until: new Date().toISOString() });
}

/** Put a draft bundle on sale. */
export async function sellBundle(port: StaffPort, offer: Row): Promise<Row> {
  return port.update("offers", offer["id"], { state: "on_sale" });
}

export function BundleDialog({ port, d, offer, onClose, onDone }: { port: StaffPort; d: BundleData; offer: Row | null; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const currency = port.currency();
  const [v, setV] = useState<BundleInputText>({ title: str(offer?.["title"]), courseIds: offer === null ? [] : coursesOf(d, offer["id"]), price: offer === null ? "" : str(num(offer["price"])) });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  // Courses on sale on their own, by title.
  const sellable = d.courses.filter((c) => ownPrice(d, c["id"]) !== null).sort((a, b) => str(a["title"]).localeCompare(str(b["title"])));
  const sum = sumOf(v.courseIds, (c) => ownPrice(d, c));
  const price = Number(v.price.replace(",", "."));
  const saving = sum !== null && v.courseIds.length >= 2 && Number.isFinite(price) && price > 0 ? savingOf(price, sum) : null;
  const run = (what: () => Promise<unknown>, words: string) => {
    setBusy(true);
    setProblem(null);
    what()
      .then(() => {
        say(words);
        onDone();
        onClose();
      })
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  const draft = offer !== null && offer["state"] === "draft";
  if (ending && offer !== null)
    return (
      <Confirm title={t(draft ? "bun.dropTitle" : "bun.endTitle", { title: str(offer["title"]) })} confirm={t(draft ? "bun.drop" : "bun.end")} danger busy={busy} error={problem} onCancel={() => setEnding(false)} onConfirm={() => run(() => endBundle(port, offer, d.offerCourses), t(draft ? "bun.dropped" : "bun.ended"))}>
        <p>{t(draft ? "bun.dropHelp" : "bun.endHelp")}</p>
      </Confirm>
    );
  return (
    <Dialog
      title={offer === null ? t("bun.new") : t("bun.edit")}
      width={560}
      onClose={onClose}
      foot={
        <>
          {offer !== null && offer["state"] !== "ended" ? (
            <Btn kind="quiet" onClick={() => setEnding(true)}>
              {t(draft ? "bun.drop" : "bun.end")}
            </Btn>
          ) : null}
          <span className="grow" />
          {offer !== null && offer["state"] === "draft" ? (
            <Btn disabled={busy} onClick={() => run(() => saveBundle(port, d, offer, v, new Date().toISOString(), t).then(() => sellBundle(port, offer)), t("bun.onSale"))}>
              {t("bun.saveAndSell")}
            </Btn>
          ) : null}
          <Btn kind="primary" disabled={busy} onClick={() => run(() => saveBundle(port, d, offer, v, new Date().toISOString(), t), t("bun.saved"))}>
            {t("staff.save")}
          </Btn>
        </>
      }
    >
      <Field id={`${id}-t`} label={t("bun.title")}>
        <input id={`${id}-t`} className="in" maxLength={140} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
      </Field>
      <fieldset className="col" style={{ border: "none", padding: 0, margin: 0, gap: 6 }}>
        <legend className="lbl">{t("bun.courses")}</legend>
        {sellable.map((c) => {
          const cid = str(c["id"]);
          const on = v.courseIds.includes(cid);
          return (
            <label key={cid} className="row" htmlFor={`${id}-c${cid}`}>
              <input id={`${id}-c${cid}`} type="checkbox" checked={on} onChange={() => setV({ ...v, courseIds: on ? v.courseIds.filter((x) => x !== cid) : [...v.courseIds, cid] })} />
              <span className="grow">{str(c["title"])}</span>
              <Mono>{fmtMoney(ownPrice(d, cid)!, currency)}</Mono>
            </label>
          );
        })}
      </fieldset>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div style={{ width: 160 }}>
          <Field id={`${id}-p`} label={t("bun.price", { currency })}>
            <input id={`${id}-p`} className="in m" inputMode="decimal" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} />
          </Field>
        </div>
        <p className="tiny grow">
          {sum !== null && v.courseIds.length >= 2 ? (
            <>
              {t("bun.oneByOne")} <Mono>{fmtMoney(sum, currency)}</Mono>
              {saving !== null ? (
                <>
                  {" · "}
                  {saving > 0 ? (
                    <>
                      {t("bun.saves")} <Mono>{fmtMoney(saving, currency)}</Mono>
                    </>
                  ) : (
                    t("bun.noSaving")
                  )}
                </>
              ) : null}
            </>
          ) : (
            t("bun.pickTwo")
          )}
        </p>
      </div>
      {offer !== null && Number.isFinite(price) && price < (num(offer["price"]) ?? 0) ? <p className="tiny">{t("bun.d59", { was: fmtMoney(num(offer["price"])!, currency) })}</p> : null}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert">
          {problem}
        </Note>
      ) : null}
    </Dialog>
  );
}
