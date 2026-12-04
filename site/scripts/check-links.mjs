// SPDX-License-Identifier: Apache-2.0
// Local link and wording check for site/public (no network). Fails (exit 1) if
//  - an href or src that is not http(s)/mailto/#anchor points to a file that does not exist inside site/public,
//  - a #fragment link points to an id that does not exist in its target page,
//  - a word the project does not use on the site appears (list below).
// Node built-ins only. Run: node site/scripts/check-links.mjs [folder]   (default folder: site/public)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PUB = process.argv[2] ? resolve(process.argv[2]) : resolve(HERE, "..", "public");
const WORDS = ["secure", "proven", "verified", "robust", "tamper-proof", "production-ready", "compliant", "certified", "audited"];

const walk = (d) => readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
const pages = walk(PUB).filter((f) => extname(f) === ".html");
const fail = [];
const idsOf = (html) => new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
let links = 0;
for (const page of pages) {
  const html = readFileSync(page, "utf8");
  const rel = page.slice(PUB.length + 1);
  for (const w of WORDS) if (new RegExp("\\b" + w + "\\b", "i").test(html)) fail.push(rel + ": word not used on this site: " + w);
  for (const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const u = m[1];
    if (/^(https?:|mailto:|data:)/.test(u)) continue;
    links++;
    const [path, frag] = u.split("#");
    const target = path === "" ? page : resolve(dirname(page), path);
    if (!existsSync(target)) { fail.push(rel + ": missing file for " + u); continue; }
    if (frag && extname(target) === ".html" && !idsOf(readFileSync(target, "utf8")).has(frag)) fail.push(rel + ": missing anchor " + u);
  }
}
if (fail.length) { console.error("LINK CHECK FAILED:\n  - " + fail.join("\n  - ")); process.exit(1); }
console.log("link check passed: " + pages.length + " pages, " + links + " local links, no unlisted words");
