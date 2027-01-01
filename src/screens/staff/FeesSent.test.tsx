/** What finance is told once an invoice has gone: one to somebody under age went to nobody by e-mail, and is handed over. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

import { I18nProvider, translator } from "../../i18n/index.tsx";
import { loadFees, type Draft } from "../../staff/fees.ts";
import { staff } from "../../staff/state.ts";
import { liveFees } from "../../dev/liveFees.ts";
import { SendDialog } from "./Fees.tsx";

/** The window's buttons as it draws them, to be pressed without a browser. */
const drawn = vi.hoisted(() => ({ buttons: [] as { kind?: string; onClick?: () => unknown }[] }));
vi.mock("../../staff/parts.tsx", async (original) => {
  const real = await original<typeof import("../../staff/parts.tsx")>();
  return { ...real, Btn: (props: (typeof drawn.buttons)[number]) => (drawn.buttons.push(props), null) };
});
vi.mock("../../components/ui.tsx", async (original) => {
  const real = await original<typeof import("../../components/ui.tsx")>();
  return { ...real, Btn: (props: (typeof drawn.buttons)[number]) => (drawn.buttons.push(props), null) };
});
vi.mock("../../staff/fees.ts", async (original) => ({ ...(await original<typeof import("../../staff/fees.ts")>()), pressSend: async () => ({ sent: true }) }));

const t = translator("en-US");
beforeEach(() => {
  drawn.buttons.length = 0;
  staff.set({ toast: null });
});

async function sendOne(key: string): Promise<{ draft: Draft; said: string | undefined; closed: number }> {
  const { port } = liveFees();
  const { drafts, adults } = (await loadFees(port))!;
  const draft = drafts.find((d) => d.key === key)!;
  let closed = 0;
  renderToStaticMarkup(
    <I18nProvider>
      <SendDialog port={port} draft={draft} adults={adults} onClose={() => (closed += 1)} onDone={() => undefined} />
    </I18nProvider>,
  );
  const send = drawn.buttons.find((b) => b.kind === "primary")!;
  send.onClick!();
  await vi.waitFor(() => expect(staff.get().toast).not.toBeNull());
  return { draft, said: staff.get().toast?.text, closed };
}

it("an invoice to somebody under age: no e-mail went, so it is printed and handed over", async () => {
  const { draft, said, closed } = await sendOne("4");
  expect(draft.minor).toBe(true);
  expect(said).toBe(t("o5.sentByHand"));
  expect(closed).toBe(1);
});
it("any other: it went out by e-mail", async () => {
  const { draft, said } = await sendOne("3");
  expect(draft.minor).toBe(false);
  expect(said).toBe(t("o5.sentOut"));
  expect(t("o5.sentOut")).not.toBe(t("o5.sentByHand"));
});
