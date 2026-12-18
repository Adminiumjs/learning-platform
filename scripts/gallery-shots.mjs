/**
 * The fidelity check's pictures (dev only): each gallery board drawn from the
 * real components, at the comps' widths, @2x, in light and dark (and RTL where
 * asked), into an output folder beside the comp boards' own shots.
 *
 *   [GALLERY=gallery-staff.html] node scripts/gallery-shots.mjs <outdir> [board[:width][:dark][:rtl] …]
 *
 * It starts Vite in-process on a free port and closes it when done. Playwright
 * is not a dependency of the app: `PLAYWRIGHT_CORE` names a playwright-core
 * package folder (default: the Adminium checkout's). With `AXE_CORE` (an
 * axe-core folder) each board is also checked for WCAG 2.2 AA and its
 * violations printed.
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const core = process.env.PLAYWRIGHT_CORE ?? "/Users/msofi/Work/projects/adminium/node_modules/.pnpm/playwright-core@1.65.2/node_modules/playwright-core";
const { chromium } = createRequire(join(core, "package.json"))("playwright-core");

const [out, ...specs] = process.argv.slice(2);
if (!out) throw new Error("usage: gallery-shots.mjs <outdir> board[:width][:dark][:rtl] …");
mkdirSync(out, { recursive: true });

const root = resolve(import.meta.dirname, "..");
const server = await createServer({ root, logLevel: "error", server: { port: 0, host: "127.0.0.1" } });
await server.listen();
const { port } = server.httpServer.address();
const browser = await chromium.launch();
try {
  for (const spec of specs) {
    const [board, w = "1440", ...flags] = spec.split(":");
    const width = Number(w);
    const dark = flags.includes("dark"), ar = flags.includes("ar"), rtl = ar || flags.includes("rtl");
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${port}/${process.env.GALLERY ?? "gallery.html"}?b=${board}${dark ? "&theme=dark" : ""}${rtl ? "&dir=rtl" : ""}${ar ? "&lang=ar-EG" : ""}${flags.find((f) => f.startsWith("skin="))?.replace(/^/, "&") ?? ""}`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const skin = flags.find((f) => f.startsWith("skin="))?.slice(5);
    const name = `${board}-${width}${dark ? "-dark" : ""}${rtl ? "-rtl" : ""}${skin ? `-${skin}` : ""}.png`;
    if (process.env.AXE_CORE) {
      await page.addScriptTag({ path: join(process.env.AXE_CORE, "axe.min.js") });
      const found = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] })).violations.map((v) => `${v.id} (${v.nodes.length})`));
      if (found.length > 0) errors.push(`axe: ${found.join(", ")}`);
    }
    // A page wider than the viewport scrolls sideways: the 390 and right-to-left pass looks for it.
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    if (wide > width + 1) errors.push(`overflow: ${wide - width}px wider than ${width}`);
    await page.screenshot({ path: join(out, name), fullPage: true });
    if (errors.length > 0) console.error(`${name}: ${errors.join(" | ")}`);
    else console.log(name);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
