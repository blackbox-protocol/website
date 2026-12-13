// SPDX-License-Identifier: Apache-2.0
// Binds the site's result figures to the frozen release facts (items/launch/WEBSITE-FACTS-AT-FREEZE.md at freeze 6).
// Fails (exit 1) if a required figure row is missing from index.html, or if a superseded figure set (freeze 5, before the
// withheld-vendor row was removed) appears on any page, or if the publication signature is described as done while it is pending.
// Node built-ins only. Run: node site/scripts/check-facts.mjs [folder]   (default folder: site/public)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PUB = process.argv[2] ? resolve(process.argv[2]) : resolve(HERE, "..", "public");
// Lead view and all-runs view at freeze 6: runs, planned, graded, matching, NOT_SUPPORTED, ERROR.
const REQUIRED_ROWS = [[24, 376, 277, 262, 79, 20], [25, 389, 281, 266, 87, 21]];
// Superseded freeze-5 sets and the earlier 21/22-run draft sets: never on the site.
const STALE = [/\b388\b[^<]{0,40}\b287\b/, /\b401\b[^<]{0,40}\b291\b/, /\b287 graded\b/, /\b267 matching\b/, /\b358 planned\b/];
// Before signing, the site may not say the release is signed. The v1.0 manifest was signed on 3 Dec 2026 (fingerprint
// d5b073dc…0bf7), so this guard is now off by default; set BB_PUBLICATION_PENDING=1 for the next unsigned release.
const SIGNED_CLAIMS = [/\bthe release is signed\b/i, /\bsigned release\b/i];
const SIGNATURE_PENDING = process.env.BB_PUBLICATION_PENDING === "1";

const walk = (d) => readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
const pages = walk(PUB).filter((f) => extname(f) === ".html");
const fail = [];
const cells = (row) => row.map((n) => `<td class="n" data-label="[^"]+">${n}</td>`).join("");
for (const page of pages) {
  const rel = page.slice(PUB.length + 1);
  const html = readFileSync(page, "utf8");
  for (const re of STALE) if (re.test(html)) fail.push(`${rel}: superseded figure set ${re}`);
  if (SIGNATURE_PENDING) for (const re of SIGNED_CLAIMS) if (re.test(html)) fail.push(`${rel}: says the release is signed while the signature is pending (${re})`);
  if (rel === "index.html") {
    for (const row of REQUIRED_ROWS) if (!new RegExp(cells(row)).test(html)) fail.push(`${rel}: results row ${row.join("/")} not found`);
    if (!/376 planned: 277 graded \(262 matching\), 79 NOT_SUPPORTED, 20 ERROR/.test(html)) fail.push(`${rel}: the headline figures do not carry all six lead values`);
  }
}
if (fail.length) { console.error("FACTS CHECK FAILED:\n  - " + fail.join("\n  - ")); process.exit(1); }
console.log("facts check passed: " + pages.length + " pages; lead and all-runs rows present; no superseded figures");
