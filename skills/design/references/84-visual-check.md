# 84 — Visual check (render it, look at it, fix it)

Reading your own code is not seeing your interface. Before delivery, render what you built in a
real browser, capture it, and critique the captures on a fixed grid. Part of pre-flight (`80`,
section I). Rendered evidence beats self-description: never describe a screen you did not capture.

## Where it runs

A headless browser on a server or in CI, in Docker: the official Playwright image
(`mcr.microsoft.com/playwright:v<version>-noble`), with the same `playwright` npm version as the
image tag. Never assume a browser on the user's laptop. Serve the page first (static file, or the
project's own server: `vite preview`, `php -S`, `python -m http.server`, a Django or Rails dev
server); use `--network host` when the server runs on the same machine.

`scripts/visual-capture.mjs` (in this skill) does the capture and the mechanical measures:

```sh
docker run --rm --ipc=host --network host -v "$PWD":/w -v "<design skill dir>":/skill:ro -w /w \
  mcr.microsoft.com/playwright:v1.55.0-noble sh -c 'cd /tmp && npm i -s playwright@1.55.0 &&
  cp /skill/scripts/visual-capture.mjs . && cd /w && node /tmp/visual-capture.mjs \
  http://localhost:4173 --hero "main > section:first-child" --out .atelier/captures/r1'
```

It writes PNGs and `report.json`, prints a summary, and exits 2 when a mechanical flag is raised.

## Capture matrix

| Capture | Viewport | Media | Why |
|---|---|---|---|
| `mobile-light` (+ full page) | 390×844, touch | light | the first screen most people see |
| `desktop-light` (+ full page) | 1440×900 | light | wide layout, measure, density |
| `*-dark` | both | `prefers-color-scheme: dark` | dark rebuilt, not inverted (`11`) |
| `*-reduced` | both | `prefers-reduced-motion: reduce` | the calm variant still reads (`23`) |
| `*-still` | both | reduced, all animation and transition off | the still-frame test |

Add a capture for any state the brief names (empty, error, open dialog) by pointing the script
at a URL or fixture that shows it.

## The still-frame test

Capture the hero with every CSS animation and transition disabled from the first paint and every
script animation cancelled. It must stand on its own: headline, supporting line and primary
action visible at full contrast, layout final. Content that only appears through an entrance
animation is invisible to reduced-motion users, to a slow script, to print and to link previews.
The script lists hero text still at opacity ~0 or with no contrast (`hiddenText`): any entry is
a P0. Fix by making the rest state the visible one and animating *from* an offset, never *to*
visibility.

## Critique grid (same six rows, every capture, every round)

| Row | Look at | Pass |
|---|---|---|
| Hierarchy | squint at the capture: what wins first, second, third? | the primary message and action win, in that order (`51`) |
| Density | white space vs content per viewport, on both widths | fits the DENSITY dial; no empty fold, no crammed mobile |
| Anti-default tells | scan against `81` | no unconsidered tell; any kept one is justified |
| Effective contrast | `lowContrast` list, then eyes on text over images or gradients (`contrastNeedsEyes`) | ≥4.5:1 text, ≥3:1 large text and UI, in light and dark (`11`, `20`) |
| Console errors | `consoleErrors`, `failedRequests` | none |
| Layout shift | `cls` (largest session window), `hScroll` | CLS ≤0.1, no horizontal scroll at 390 (`82`, `20`) |

Severity: **P0** blocks use (hidden or unreadable content, contrast fail, console error that
breaks a feature, h-scroll at 390) · **P1** major (hierarchy wrong, CLS >0.1, dark or
reduced variant broken, unjustified tell) · **P2** minor polish · **P3** nit. Write each as
`[P1] mobile-light, hero — observation → impact → fix`, with the capture file as proof.

## The loop (at most 3 rounds)

1. Capture → critique every capture on the grid → list findings by severity.
2. Fix every P0 and P1 in the code. Do not touch P2/P3 until P0/P1 are gone.
3. Recapture into a new folder (`r2`, `r3`) and critique again.

Stop as soon as a round has no P0 and no P1. After round 3, stop anyway: report what is left,
and pre-flight fails while a P0 or P1 remains. More rounds hide a design problem behind tweaks:
say so and propose the structural change instead.

## Without a browser

If no browser can run (no server, no Docker, no CI), say so in plain words, run only the checks
the code proves (tokens, contrast pairs from the token table, semantics), and label the
delivery **"not visually verified"**. Never write "looks good" about a screen nobody rendered.
If you can run the script but cannot view images, use `report.json` only and say the visual
rows (hierarchy, density, tells) were not reviewed.

## Framework notes

Plain HTML: point the script at the file. React, Vue, Svelte: build, then capture the preview
server, not the dev overlay. Server templates (PHP, Python): capture the rendered route with
realistic data. htmx: capture after the swap settles, through a URL that renders that state.

## Report

Round count · captures folder · findings left by severity · still-frame result · the flags
from `report.json` · or the label "not visually verified" with the reason.
