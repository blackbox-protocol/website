# blackboxprotocol.dev — launch site

Static launch site for Blackbox Protocol. Plain HTML/CSS with ~15 lines of vanilla
JS. No framework, no bundler, no dependencies, no trackers, no external fonts, no
CDNs. The only outbound links are GitHub and `mailto:`.

## Layout

```
site/
  _incoming/        Reference inputs (NOT deployed, gitignored):
                      reference.html  — approved look / layout / copy
                      hero.jpg demo.mp4 poster.jpg blackbox-demo.gif
  public/           Deploy root:
                      index.html      — the page
                      styles.css      — all styles (external → strict CSP)
                      main.js         — on-screen autoplay, respects reduced motion
                      assets/         — hero.jpg demo.mp4 poster.jpg
                                        blackbox-demo.gif favicon.svg
  scripts/          Guard scripts (Node built-ins only):
                      check-content.mjs   — fails on any banned phrase / number
                      check-external.mjs  — fails on any non-GitHub/mailto request
                      list-sentences.mjs  — prints every sentence for fact-checking
  netlify.toml      Deploy config (CONFIG ONLY — not deployed)
```

The four media files in `public/assets/` are byte-for-byte copies of the originals
in `_incoming/` (verified by SHA-256). The recording is never re-encoded.

## Build & preview

No build step. Serve `site/public` with any static server:

```
npx serve site/public        # or: python -m http.server -d site/public 8080
```

## Checks

```
node site/scripts/check-content.mjs    # banned phrases / numbers (exit 1 on hit)
node site/scripts/check-external.mjs   # external-request allowlist (exit 1 on hit)
node site/scripts/list-sentences.mjs   # human fact-check aid (prints, never fails)
```

`check-content` and `check-external` run in CI on any change under `site/`
(`.github/workflows/site-content.yml`). `check-content` permits the single exact
denial string `No formal verification.` and nothing else containing that phrase.

## Deploy (Netlify) — not done yet

`netlify.toml` sets `publish = "public"` and strict security headers (CSP locked to
`'self'`/`'none'`). Because the file lives at `site/netlify.toml`, the Netlify
site's **base directory** must be set to `site`. No deploy has been run and DNS is
untouched — awaiting sign-off.

## Live in-browser verifier — future phase, not built

The demo section is structured to later host a real in-browser verifier built from
this repo's `@blackbox/core` browser bundle (`packages/core` → `dist/browser/
blackbox-core.js`). When built, every on-page output must come from that real
bundle running in the browser — no fake terminal, no canned or simulated results.
If the bundle fails to load, show an error, never fallback output. See the Phase 2
feasibility notes in the project history for what runs today and what a `@blackbox/
gate` browser bundle would additionally require (including its own reproducibility
+ CI hash check before any "byte-identical rebuild" claim covers it).
