// SPDX-License-Identifier: Apache-2.0
// Fails (exit 1) if any banned phrase or number appears in the deployable site
// source (site/public). The ONLY allowed use of the phrase "formal verification"
// is the exact denial string "No formal verification."
//
// Scope: site/public only — the scanner never reads this script or the README,
// so the banned list documented there cannot flag itself.
//
// Node built-ins only. Run: node site/scripts/check-content.mjs

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(HERE, "..", "public");

// Text file extensions worth scanning; binary assets are skipped.
const TEXT_EXT = new Set([".html", ".htm", ".css", ".js", ".mjs", ".svg", ".json", ".txt", ".webmanifest", ".xml"]);

// Case-insensitive substring phrases that must never appear.
const BANNED_PHRASES = [
  "proves what software did",
  "no trust required",
  "all seven axes pass",
  "nist certified",
];

// Case-insensitive whole-word bans.
const BANNED_WORDS = [
  "prove", "proves", "proven", "proof", "proofs",
  "compatible", "aligned",
  "slsa", "sigstore",
];

// "in-toto" as a whole token (hyphenated).
const BANNED_TOKENS = ["in-toto"];

// Banned numbers, comma-optional, not embedded in a longer digit run.
const BANNED_NUMBER_RE = /(?<!\d)(1,?143|1,?752|127,?000)(?!\d)/i;

// The sole permitted occurrence of "formal verification".
const ALLOWED_FORMAL = "No formal verification.";

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const failures = [];

for (const file of walk(PUBLIC_DIR)) {
  if (!TEXT_EXT.has(extname(file).toLowerCase())) continue;
  const raw = readFileSync(file, "utf8");
  const lower = raw.toLowerCase();
  const rel = file.slice(PUBLIC_DIR.length + 1);

  for (const phrase of BANNED_PHRASES) {
    if (lower.includes(phrase)) failures.push(`${rel}: banned phrase "${phrase}"`);
  }
  for (const word of BANNED_WORDS) {
    if (new RegExp(`\\b${word}\\b`, "i").test(raw)) failures.push(`${rel}: banned word "${word}"`);
  }
  for (const tok of BANNED_TOKENS) {
    if (lower.includes(tok)) failures.push(`${rel}: banned token "${tok}"`);
  }
  const numMatch = raw.match(BANNED_NUMBER_RE);
  if (numMatch) failures.push(`${rel}: banned number "${numMatch[0]}"`);

  // "formal verification" is banned except the exact allowed denial string.
  const stripped = raw.split(ALLOWED_FORMAL).join("");
  if (/formal verification/i.test(stripped)) {
    failures.push(`${rel}: "formal verification" used outside the allowed "${ALLOWED_FORMAL}" denial`);
  }
}

if (failures.length > 0) {
  console.error("CONTENT CHECK FAILED:");
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log("content check passed: no banned phrases or numbers in site/public");
