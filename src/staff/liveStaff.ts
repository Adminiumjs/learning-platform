/**
 * The staff port on a live install: Adminium's same-origin session transport (`@adminiumjs/app-kit/staff`), as the
 * signed-in person, under their grants. Reads page through the data API, writes go to it as `{ values }`, O8's
 * figures are widget queries (`reports/o8.ts`), and a part switches with the parts route (O11).
 *
 * Doors that wait on an unbuilt change have no figures here: `extra` is null and the screen says so (DT16-4).
 */
import { createSessionTransport, type SessionTransport, type StaffConfig } from "@adminiumjs/app-kit/staff";

import type { TableAction } from "../manifest/doors.ts";
import { foldAnswers, reportQueries, type ReportScope } from "../reports/o8.ts";
import { APP_KEY } from "../surface-nav.ts";
import { normalise } from "./columns.ts";
import { roleOf } from "./nav.ts";
import type { MemberPanel, ModuleId, Row, StaffMe, StaffPort } from "./port.ts";

const PAGE = 500;

export function liveStaff(config: StaffConfig, refreshToken: () => Promise<string | null>, fetchImpl?: typeof fetch): StaffPort {
  // An add-on's tables, by `<key>/<table>` (`earnings/lines`): read and written as the app's own, under this person's grants.
  const addOnTables = Object.fromEntries(Object.entries(config.addOns ?? {}).flatMap(([key, addOn]) => Object.entries(addOn.tables).map(([short, real]) => [`${key}/${short}`, real] as const)));
  const tableOfRef: Record<string, string> = { ...config.tables, ...addOnTables };
  const transport: SessionTransport = createSessionTransport({
    tableOfRef,
    connectionId: config.connectionId ?? undefined,
    installId: config.installId,
    staff: { csrfToken: config.csrfToken, timezone: config.timezone, timezoneSource: config.timezoneSource, serverTimezone: config.serverTimezone, currency: config.currency },
    refreshToken,
    ...(fetchImpl !== undefined ? { fetchImpl } : {}),
  });
  // The transport takes its CSRF token from the staff config on its first `config()`: asked once, before any write.
  let configured: Promise<unknown> | null = null;
  const send = async <T,>(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): Promise<T> => {
    configured ??= transport.port.config();
    await configured;
    return transport.mutate<T>(path, method, body);
  };
  const tables = config.access?.tables ?? {};
  // An add-on's table is listed under its real name.
  const can = (table: string, action: TableAction) => (tables[table] ?? tables[addOnTables[table] ?? ""])?.includes(action) ?? false;
  const held = config.access?.roles ?? [];
  const role = roleOf(
    held.map((r) => r.slug),
    APP_KEY,
    can("settings", "update"),
  );
  const me: StaffMe = {
    id: config.user?.id ?? null,
    name: config.user?.name ?? config.user?.email ?? "",
    email: config.user?.email ?? "",
    role,
    // The role as this install names it; the owner holds none, and the frame says "Owner".
    roleName: held.find((r) => r.slug === `${APP_KEY}-${role ?? ""}`)?.name ?? "",
    can,
    secondFactorNeeded: config.secondFactorNeeded === true,
  };
  const zone = config.timezone ?? "UTC";
  const modules: Record<ModuleId, boolean> = { creator: true, academy: false, school: false, ...(config.modules ?? {}) } as Record<ModuleId, boolean>;
  const dataPath = async (ref: string, id?: unknown) => {
    const name = tableOfRef[ref];
    if (name === undefined) throw new Error(`no table for ${ref}`);
    const conn = await transport.connection();
    return `/api/v1/data/${encodeURIComponent(conn)}/${encodeURIComponent(name)}${id === undefined ? "" : `/${encodeURIComponent(String(id))}`}`;
  };
  const today = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return `${p["year"]}-${p["month"]}-${p["day"]}`;
  };
  return {
    source: "live",
    me: () => me,
    zone: () => zone,
    currency: () => config.currency ?? "EUR",
    today,
    modules: () => ({ ...modules }),
    addOns: () => Object.keys(config.addOns ?? {}),
    rows: async (ref) => {
      const out: Row[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const { data } = await transport.port.list<Row>(ref, { limit: PAGE, offset, order: "id.asc" });
        out.push(...data.map((r) => normalise(ref, r)));
        if (data.length < PAGE) return out;
      }
    },
    create: async (ref, values) => normalise(ref, (await send<{ data?: Row }>(await dataPath(ref), "POST", { values })).data ?? {}),
    remove: async (ref, id) => {
      const path = await dataPath(ref, id);
      try {
        await send(path, "DELETE");
      } catch (error) {
        // A row the school's mails name (LA44): the mail lets go of it as it goes, so a removal held up only by the
        // outbox goes ahead; any other row that points at it is the person's to review, and stops it.
        const refs = (error as { details?: { references?: { table?: string; label?: string; count?: number }[] } }).details?.references;
        const outbox = config.tables["outbox"];
        const onlyMail = refs !== undefined && refs.length > 0 && refs.every((r) => (r.count ?? 0) === 0 || r.table === outbox || /outbox/i.test(`${r.table ?? ""} ${r.label ?? ""}`));
        if (!onlyMail) throw error;
        await send(`${path}?confirm=true`, "DELETE");
      }
    },
    // LA33: the session's own file route, the CSRF token taken on the first config().
    upload: async (file, target) => {
      configured ??= transport.port.config();
      await configured;
      const sent = await transport.upload(file, {
        filename: target.filename,
        table: await transport.tableId(config.tables[target.table] ?? target.table),
        column: target.column,
        ...(target.recordId === undefined ? {} : { recordId: String(target.recordId) }),
      });
      return sent.ref ?? sent.file.id;
    },
    bytes: async (path) => {
      const got = await transport.bytes(path);
      return { bytes: new Uint8Array(await got.blob.arrayBuffer()), filename: got.filename };
    },
    memberPanel: async (memberId) => {
      const query = `connectionId=${encodeURIComponent(await transport.connection())}&table=${encodeURIComponent(await transport.tableId(config.tables["memberships"] ?? "memberships"))}&memberKey=${encodeURIComponent(String(memberId))}`;
      try {
        return (await transport.get<{ data: MemberPanel | null }>(`/api/v1/payments/memberships/member?${query}`)).data;
      } catch (error) {
        if ((error as { status?: number }).status === 404) return null;
        throw error;
      }
    },
    memberAction: async (id, input) => {
      await send("/api/v1/payments/memberships/action", "POST", { id, ...input });
    },
    update: async (ref, id, patch) => normalise(ref, (await send<{ data?: Row }>(await dataPath(ref, id), "PATCH", { values: patch })).data ?? {}),
    reports: async (scope) => {
      const connectionId = await transport.connection();
      const full: ReportScope = { ...scope, connectionId, table: (ref) => config.tables[ref] ?? ref };
      const queries = reportQueries(full, (ref) => can(ref, "read"));
      const reply = await send<{ results: Record<string, { result?: unknown }> }>("/api/v1/widget-data/batch", "POST", {
        requests: Object.entries(queries).map(([instanceId, descriptor]) => ({ instanceId, descriptor })),
      });
      const answers = Object.fromEntries(Object.entries(reply.results).map(([k, a]) => [k, a.result]));
      const courses = (await transport.port.list<Row>("courses", { limit: PAGE, offset: 0, where: { column: "kind", op: "eq", value: "recorded" } })).data;
      return foldAnswers(full, answers, new Set(courses.map((c) => Number(c["id"]))));
    },
    setPart: async (part, on) => {
      await send(`/api/v1/apps/${APP_KEY}/parts/${encodeURIComponent(part)}`, "PUT", { on });
      modules[part] = on;
    },
    payments: () => ({ on: config.payments?.on ?? false, online: config.payments?.online ?? false }),
    addSample: async () => {
      const path = `/api/v1/apps/${APP_KEY}/sample-data`;
      await send(path, "POST");
      for (let i = 0; i < 150; i++) {
        if ((await transport.get<{ loaded?: boolean }>(path)).loaded === true) return;
        await new Promise((r) => setTimeout(r, 2000));
      }
      throw new Error("The sample is still being added. Look again in a few minutes.");
    },
    extra: null,
  };
}
