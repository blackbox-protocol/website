// SPDX-License-Identifier: Apache-2.0
// ULTRA-1 phase 2, items 36 and 37: direct tests for the three guard scripts of the local site
// (check-content.mjs, check-links.mjs, check-external.mjs). Each case copies the three scripts into a new
// temporary site folder (scripts/ beside public/) and runs them there on small fixture pages, so the scripts are
// tested on inputs that fail as well as on inputs that pass. The last group runs the scripts on the real
// site/public and, when the folder is present, on the showroom mockup (read only).
// Run: node --test site/scripts/ultra1-site-scripts.test.mjs      (Node 22; no dependencies)
// The words the scripts ban are built from pieces below, so this file does not itself hold them as plain text.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
const SITE = join(HERE, "..");
const j = (...p) => p.join("");
const SHOWROOM = process.env.BB_SHOWROOM_DIR ?? ""; // optional local showroom copy; tests that need it skip when unset

function makeSite(files) {
  const root = mkdtempSync(join(tmpdir(), "u1-site-"));
  mkdirSync(join(root, "scripts"), { recursive: true });
  for (const n of ["check-content.mjs", "check-links.mjs", "check-external.mjs"]) cpSync(join(HERE, n), join(root, "scripts", n));
  mkdirSync(join(root, "public"), { recursive: true });
  for (const [rel, body] of Object.entries(files)) {
    const p = join(root, "public", ...rel.split("/"));
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, body);
  }
  return root;
}
function run(root, script, args = []) {
  const r = spawnSync(process.execPath, [join(root, "scripts", script), ...args], { encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const page = (body) => `<!doctype html><html><head><title>t</title></head><body>${body}</body></html>\n`;

// ---------------------------------------------------------------- check-content
const CONTENT_OK = "content check passed: no banned phrases or numbers in site/public\n";

test("check-content: a clean page passes with the exact success line", () => {
  const r = run(makeSite({ "index.html": page("<p>Receipts can be checked offline.</p>") }), "check-content.mjs");
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, CONTENT_OK);
});

for (const phrase of [j("proves what ", "software did"), j("no trust ", "required"), j("all seven ", "axes pass"), j("nist ", "certified")]) {
  test(`check-content: the banned phrase "${phrase}" fails, also in upper case, and names the file`, () => {
    for (const text of [phrase, phrase.toUpperCase()]) {
      const r = run(makeSite({ "sub/page.html": page(`<p>x ${text} y</p>`) }), "check-content.mjs");
      assert.equal(r.code, 1);
      assert.match(r.err, /CONTENT CHECK FAILED/);
      assert.ok(r.err.includes(`sub/page.html: banned phrase "${phrase}"`) || r.err.includes(`sub\\page.html: banned phrase "${phrase}"`), r.err);
    }
  });
}

for (const word of ["prove", "proves", j("pro", "ven"), j("pro", "of"), j("pro", "ofs"), j("compat", "ible"), j("ali", "gned"), j("sl", "sa"), j("sig", "store")]) {
  test(`check-content: the banned word "${word}" fails (whole word, any case); a longer word that contains it passes`, () => {
    const bad = run(makeSite({ "index.html": page(`<p>a ${word.toUpperCase()} b</p>`) }), "check-content.mjs");
    assert.equal(bad.code, 1);
    assert.ok(bad.err.includes(`banned word "${word}"`), bad.err);
    const longer = run(makeSite({ "index.html": page(`<p>a un${word}ing b and ${word}ish</p>`) }), "check-content.mjs");
    assert.equal(longer.code, 0, longer.err);
  });
}

test("check-content: the hyphenated token is banned anywhere in the text, in any case", () => {
  const r = run(makeSite({ "index.html": page("<p>uses In-Toto metadata</p>") }), "check-content.mjs");
  assert.equal(r.code, 1);
  assert.ok(r.err.includes(j('banned token "in-', 'toto"')), r.err);
});

for (const [text, expectFail] of [["1,143", true], ["1143", true], ["1,752", true], ["1752", true], ["127,000", true], ["127000", true],
  ["21,752", false], ["1,7520", false], ["11430", false], ["1,144", false], ["1,753", false], ["127,001", false], ["x1,752y", true]]) {
  test(`check-content: the number ${text} is ${expectFail ? "banned" : "not banned"} (digit boundaries)`, () => {
    const r = run(makeSite({ "index.html": page(`<p>count ${text} here</p>`) }), "check-content.mjs");
    assert.equal(r.code, expectFail ? 1 : 0, r.err);
    if (expectFail) assert.match(r.err, /banned number/);
  });
}

test("check-content: retired v1.0.0 identity values are blocked (run id and commit anywhere; file count and manifest prefix outside the previous-release block)", () => {
  // hosted-run id anywhere fails
  assert.equal(run(makeSite({ "index.html": page("<p>hosted run 47107029633</p>") }), "check-content.mjs").code, 1);
  // candidate commit anywhere fails
  assert.equal(run(makeSite({ "index.html": page("<p>commit 9039b5db</p>") }), "check-content.mjs").code, 1);
  // file count and manifest prefix OUTSIDE the previous-release block fail
  assert.equal(run(makeSite({ "index.html": page("<p>pins 1,118 files (8f2be984)</p>") }), "check-content.mjs").code, 1);
  // the same values INSIDE a previous-release line pass
  assert.equal(run(makeSite({ "index.html": page('<p class="prev-release">v1.0.0 pinned 1,118 files (8f2be984…)</p>') }), "check-content.mjs").code, 0);
});

test("check-content: the phrase about formal checking is allowed only as the exact denial sentence", () => {
  const f = j("formal ", "verification");
  assert.equal(run(makeSite({ "index.html": page(`<p>No ${f}.</p>`) }), "check-content.mjs").code, 0);
  assert.equal(run(makeSite({ "index.html": page(`<p>No ${f}. And later: No ${f}.</p>`) }), "check-content.mjs").code, 0, "two exact denials in one file");
  assert.equal(run(makeSite({ "index.html": page(`<p>We offer ${f}.</p>`) }), "check-content.mjs").code, 1);
  assert.equal(run(makeSite({ "index.html": page(`<p>no ${f}.</p>`) }), "check-content.mjs").code, 1, "lower-case n is not the exact sentence");
  assert.equal(run(makeSite({ "index.html": page(`<p>No ${f}.</p><p>Some ${f.toUpperCase()}</p>`) }), "check-content.mjs").code, 1, "an exact denial does not excuse another use");
});

test("check-content: text files of every scanned type are read, in sub folders too; other types are not", () => {
  const bad = j("no trust ", "required");
  for (const ext of ["html", "htm", "css", "js", "mjs", "svg", "json", "txt", "webmanifest", "xml"]) {
    const r = run(makeSite({ [`a/b/file.${ext}`]: bad }), "check-content.mjs");
    assert.equal(r.code, 1, `.${ext} is scanned`);
  }
  for (const ext of ["png", "gif", "mp4", "jpg", "bin"]) {
    const r = run(makeSite({ [`a/file.${ext}`]: bad }), "check-content.mjs");
    assert.equal(r.code, 0, `.${ext} is not scanned`);
  }
  assert.equal(run(makeSite({ "UPPER.HTML": bad }), "check-content.mjs").code, 1, "the extension compares in lower case");
});

test("check-content: every failing file is listed, one line each", () => {
  const r = run(makeSite({ "a.html": j("no trust ", "required"), "b.css": "/* 1,752 */", "c.txt": "fine" }), "check-content.mjs");
  assert.equal(r.code, 1);
  const lines = r.err.trim().split("\n").filter((l) => l.startsWith("  - "));
  assert.equal(lines.length, 2, r.err);
});

// ---------------------------------------------------------------- check-links
const LINK_WORDS = [j("sec", "ure"), j("pro", "ven"), j("veri", "fied"), j("rob", "ust"), j("tamper", "-proof"), j("production", "-ready"), j("compl", "iant"), j("cert", "ified"), j("aud", "ited")];

test("check-links: a clean page passes and the message counts pages and local links only", () => {
  const files = {
    "index.html": page('<a href="evidence.html#top">e</a><a href="https://example.org/x">x</a><a href="mailto:a@b.c">m</a><img src="data:image/png;base64,AAAA"><link href="s.css"><a href="#top" id="top">t</a>'),
    "evidence.html": page('<h1 id="top">e</h1><a href="index.html">back</a>'),
    "s.css": "body{}",
  };
  const r = run(makeSite(files), "check-links.mjs");
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, "link check passed: 2 pages, 4 local links, no unlisted words\n");
});

test("check-links: a missing local file fails and names page and link", () => {
  const r = run(makeSite({ "index.html": page('<a href="nope.html">n</a>') }), "check-links.mjs");
  assert.equal(r.code, 1);
  assert.ok(r.err.includes("index.html: missing file for nope.html"), r.err);
});

test("check-links: a src attribute is checked like an href", () => {
  const r = run(makeSite({ "index.html": page('<img src="assets/none.png">') }), "check-links.mjs");
  assert.equal(r.code, 1);
  assert.ok(r.err.includes("missing file for assets/none.png"), r.err);
});

test("check-links: a missing anchor fails; a present anchor passes; an own-page anchor is checked", () => {
  const files = { "index.html": page('<a href="b.html#there">ok</a>'), "b.html": page('<p id="there">x</p>') };
  assert.equal(run(makeSite(files), "check-links.mjs").code, 0);
  const miss = run(makeSite({ ...files, "b.html": page('<p id="other">x</p>') }), "check-links.mjs");
  assert.equal(miss.code, 1);
  assert.ok(miss.err.includes("missing anchor b.html#there"), miss.err);
  const own = run(makeSite({ "index.html": page('<a href="#nowhere">x</a>') }), "check-links.mjs");
  assert.equal(own.code, 1);
  assert.ok(own.err.includes("missing anchor #nowhere"), own.err);
});

test("check-links: a fragment on a target that is not a page is not checked", () => {
  const r = run(makeSite({ "index.html": page('<a href="s.css#anything">c</a>'), "s.css": "x" }), "check-links.mjs");
  assert.equal(r.code, 0, r.err);
});

test("check-links: a link in a sub folder page resolves from that page, not from the site root", () => {
  const ok = run(makeSite({ "docs/a.html": page('<a href="../index.html">up</a><a href="b.html">side</a>'), "docs/b.html": page("x"), "index.html": page("y") }), "check-links.mjs");
  assert.equal(ok.code, 0, ok.err);
  const bad = run(makeSite({ "docs/a.html": page('<a href="index.html">wrong</a>'), "index.html": page("y") }), "check-links.mjs");
  assert.equal(bad.code, 1);
  assert.ok(bad.err.includes("missing file for index.html"), bad.err);
});

for (const w of LINK_WORDS) {
  test(`check-links: the unlisted word "${w}" fails in any case; a longer word that contains it passes`, () => {
    const bad = run(makeSite({ "index.html": page(`<p>this is ${w.toUpperCase()}.</p>`) }), "check-links.mjs");
    assert.equal(bad.code, 1);
    assert.ok(bad.err.includes(`word not used on this site: ${w}`), bad.err);
    const longer = run(makeSite({ "index.html": page(`<p>in${w}ness and ${w}s</p>`) }), "check-links.mjs");
    assert.equal(longer.code, 0, longer.err);
  });
}

test("check-links: only pages are read for words; a folder argument replaces site/public", () => {
  const root = makeSite({ "index.html": page("clean") });
  const other = mkdtempSync(join(tmpdir(), "u1-other-"));
  writeFileSync(join(other, "index.html"), page(`<p>${LINK_WORDS[0]}</p>`));
  writeFileSync(join(other, "note.css"), `/* ${LINK_WORDS[1]} */`);
  const r = run(root, "check-links.mjs", [other]);
  assert.equal(r.code, 1);
  assert.ok(r.err.includes(`word not used on this site: ${LINK_WORDS[0]}`));
  assert.ok(!r.err.includes(LINK_WORDS[1]), "the css file is not read for words");
  assert.equal(run(root, "check-links.mjs").code, 0);
});

// ---------------------------------------------------------------- check-external
test("check-external: github.com (http or https, www or not) and the svg namespace are allowed; the rest is listed", () => {
  const ok = run(makeSite({ "index.html": page('<a href="https://github.com/o/r">g</a><a href="http://www.github.com">w</a><svg xmlns="http://www.w3.org/2000/svg"></svg>') }), "check-external.mjs");
  assert.equal(ok.code, 0, ok.err);
  assert.ok(ok.out.includes("external check passed"));
  assert.equal(ok.out.split("\n").filter((l) => l.startsWith("  ok  ")).length, 3);
});

for (const url of ["https://example.com/x", "https://github.com.evil.example/x", "https://notgithub.com/x", "https://www.w3.org/2000/svg/extra",
  "http://cdn.example.org/lib.js", "https://githubusercontent.com/x"]) {
  test(`check-external: ${url} is refused`, () => {
    const r = run(makeSite({ "index.html": page(`<script src="${url}"></script>`) }), "check-external.mjs");
    assert.equal(r.code, 1);
    assert.ok(r.err.includes(`index.html: ${url}`), r.err);
  });
}

test("check-external: a url written inside css url(...) and inside a js string is found; mailto is not a request", () => {
  assert.equal(run(makeSite({ "s.css": "a{background:url(https://cdn.example.org/i.png)}" }), "check-external.mjs").code, 1);
  assert.equal(run(makeSite({ "m.js": 'fetch("https://api.example.org/v")' }), "check-external.mjs").code, 1);
  assert.equal(run(makeSite({ "index.html": page('<a href="mailto:a@b.c">m</a>') }), "check-external.mjs").code, 0);
});

// ---------------------------------------------------------------- the real site and the showroom mockup
test("real site/public: the content check passes with its exact line", () => {
  const r = spawnSync(process.execPath, [join(HERE, "check-content.mjs")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, CONTENT_OK);
});

test("real site/public: the link check passes: 2 pages, 38 local links, no unlisted words", () => {
  const r = spawnSync(process.execPath, [join(HERE, "check-links.mjs")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "link check passed: 2 pages, 38 local links, no unlisted words\n");
});

test("real site/public: the external check passes and the only references are github.com and the svg namespace", () => {
  const r = spawnSync(process.execPath, [join(HERE, "check-external.mjs")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const refs = r.stdout.split("\n").filter((l) => l.startsWith("  ok  "));
  assert.ok(refs.length > 0);
  for (const l of refs) assert.match(l, /https?:\/\/(www\.)?github\.com\/|https?:\/\/www\.w3\.org\/2000\/svg$/);
});

test("real site/public: the facts check passes (freeze-6 rows present, no superseded figures)", () => {
  const r = spawnSync(process.execPath, [join(HERE, "check-facts.mjs")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.startsWith("facts check passed"), r.stdout);
});

test("check-facts: a superseded figure set and a 'release is signed' claim each fail", () => {
  const root = mkdtempSync(join(tmpdir(), "u1-facts-"));
  mkdirSync(join(root, "scripts"), { recursive: true });
  cpSync(join(HERE, "check-facts.mjs"), join(root, "scripts", "check-facts.mjs"));
  mkdirSync(join(root, "public"), { recursive: true });
  writeFileSync(join(root, "public", "a.html"), page("<p>25 runs, 287 graded</p><p>The release is signed.</p>"));
  const r = spawnSync(process.execPath, [join(root, "scripts", "check-facts.mjs")], { encoding: "utf8", env: { ...process.env, BB_PUBLICATION_PENDING: "1" } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /superseded figure set/);
  assert.match(r.stderr, /signature is pending/);
});

test("real site/public: the two pages and the files they use exist", () => {
  for (const f of ["index.html", "evidence.html", "styles.css", "main.js", "assets/hero.jpg", "assets/demo.mp4", "assets/poster.jpg", "assets/blackbox-demo.gif", "assets/favicon.svg"]) {
    assert.ok(existsSync(join(SITE, "public", f)), f);
  }
});

const hasShowroom = existsSync(join(SHOWROOM, "index.html"));
test("showroom mockup (item 37): the link and word check passes: 1 page, 0 local links", { skip: !hasShowroom }, () => {
  const r = spawnSync(process.execPath, [join(HERE, "check-links.mjs"), SHOWROOM], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "link check passed: 1 pages, 0 local links, no unlisted words\n");
});

test("showroom mockup (item 37): the external check passes on a copy; the content check of the site would refuse the word in its Limit column", { skip: !hasShowroom }, () => {
  const root = makeSite({});
  cpSync(join(SHOWROOM, "index.html"), join(root, "public", "index.html"));
  assert.equal(run(root, "check-external.mjs").code, 0);
  const c = run(root, "check-content.mjs");
  assert.equal(c.code, 1, "the site content check is not part of the showroom's checks; it would fail on this word");
  assert.ok(c.err.includes(j('banned word "pro', 'of"')), c.err);
});
