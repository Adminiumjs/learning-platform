/**
 * An add-on packed from its built package, as an operator uploads it (tests only). The Forms add-on is read from a
 * checkout of the add-ons repo (`FORMS_ADD_ON`, default `~/Work/projects/add-ons/packages/forms`), built (`dist/`).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";

import { bundle } from "@adminiumjs/app-kit/testing";

import type { PackedAddOn } from "./staffInstall.ts";

export const FORMS_ADD_ON = process.env["FORMS_ADD_ON"] ?? join(homedir(), "Work", "projects", "add-ons", "packages", "forms");

/** Why the Forms add-on can't be packed here, or null. */
export function formsMissing(): string | null {
  if (!existsSync(join(FORMS_ADD_ON, "manifest.json"))) return `no Forms add-on at ${FORMS_ADD_ON} (FORMS_ADD_ON)`;
  if (!existsSync(join(FORMS_ADD_ON, "dist"))) return `the Forms add-on at ${FORMS_ADD_ON} is not built`;
  return null;
}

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
