/**
 * An add-on packed from its built package, as an operator uploads it (tests only). Forms and Earnings are read from a
 * checkout of the add-ons repo (`FORMS_ADD_ON`, `EARNINGS_ADD_ON`, default `~/Work/projects/add-ons/packages/<name>`),
 * built (`dist/`).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";

import { bundle } from "@adminiumjs/app-kit/testing";

import type { PackedAddOn } from "./staffInstall.ts";

export const FORMS_ADD_ON = process.env["FORMS_ADD_ON"] ?? join(homedir(), "Work", "projects", "add-ons", "packages", "forms");
export const EARNINGS_ADD_ON = process.env["EARNINGS_ADD_ON"] ?? join(homedir(), "Work", "projects", "add-ons", "packages", "earnings");
export const INVOICES_ADD_ON = process.env["INVOICES_ADD_ON"] ?? join(homedir(), "Work", "projects", "add-ons", "packages", "invoices");

/** Why an add-on can't be packed from `root` here, or null. */
function addOnMissing(name: string, root: string, variable: string): string | null {
  if (!existsSync(join(root, "manifest.json"))) return `no ${name} add-on at ${root} (${variable})`;
  if (!existsSync(join(root, "dist"))) return `the ${name} add-on at ${root} is not built`;
  return null;
}
/** Why the Forms add-on can't be packed here, or null. */
export const formsMissing = (): string | null => addOnMissing("Forms", FORMS_ADD_ON, "FORMS_ADD_ON");
/** Why the Earnings add-on can't be packed here, or null. */
export const earningsMissing = (): string | null => addOnMissing("Earnings", EARNINGS_ADD_ON, "EARNINGS_ADD_ON");
/** Why the Invoices add-on can't be packed here, or null. */
export const invoicesMissing = (): string | null => addOnMissing("Invoices", INVOICES_ADD_ON, "INVOICES_ADD_ON");

export function packAddOn(root: string): PackedAddOn {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as Record<string, unknown> & { name: string; version: string; files: string[] };
  const files: Record<string, Buffer> = {};
  const add = (path: string) => {
    const absolute = join(root, path);
    if (!existsSync(absolute)) return;
    if (statSync(absolute).isDirectory()) {
      for (const name of readdirSync(absolute)) add(join(path, name));
      return;
    }
    files[relative(root, absolute).split("\\").join("/")] = readFileSync(absolute);
  };
  for (const entry of pkg.files) add(entry);
  const { devDependencies: _dev, scripts: _scripts, ...shipped } = pkg;
  files["package.json"] = Buffer.from(JSON.stringify({ ...shipped, name: pkg.name.replace(/^@adminium\//, "@adminiumjs/") }));
  const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")) as { key: string; version: string };
  return { ...bundle(files), key: manifest.key, version: manifest.version };
}
