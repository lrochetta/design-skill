# 84 — Visual check (render it, look at it, fix it)

Reading your own code is not seeing your interface. Before delivery, render what you built in a
real browser, capture it, critique the captures, fix, recapture. Pre-flight section I (`80`).
Never describe a screen you did not capture.

## Run it

A headless browser wherever the project runs code: locally with Playwright installed, in its official Docker image, in CI or on the project's test server — follow the project's own rules (AGENTS.md, CLAUDE.md) on where code may run. In Docker, use the official Playwright image with the same
`playwright` npm version as the image tag. Serve the
page first (static file, `vite preview`, `php -S`, `python -m http.server`, a Django or Rails
server). Run as the host user so captures are not owned by root, and add `.atelier/` to the
project's `.gitignore`:

```sh
docker run --rm --ipc=host --network host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD":/w -v "<design skill dir>":/skill:ro -w /w mcr.microsoft.com/playwright:v1.55.0-noble \
  sh -c 'cd /tmp && npm i -s playwright@1.55.0 && cp /skill/scripts/visual-capture.mjs . &&
  cd /w && node /tmp/visual-capture.mjs http://localhost:4173 --out .atelier/captures/r1'
```

| Option | Default | Use |
|---|---|---|
| `--viewports` | `mobile,desktop` | names or `WxH` (`1024x768`) |
| `--checks` | `focus,reflow,zoom` | subset, or `none` |
| `--hero <css>` | first screen | region for the still-frame test |
| `--settle <ms>` | 1200 | wait for late content |
| `--tabs`, `--focus-shots` | 60, 12 | focus walk length, focus captures |
| `--no-fail` | off | exit 0 even when flagged |

Output: PNGs, `report.json`, a summary; exit 2 when a flag is raised. Each flag carries a rule id
(`WCAG 1.4.10`, `84:still-frame`…). Fixtures and their expected flags: `tests/visual-check/`.

## What it captures and measures

| Capture | What | Settles |
|---|---|---|
| `<vp>-light` (+ full), `-dark`, `-reduced` | 390×844 touch, 1440×900; colour scheme, reduced motion | hierarchy, density, dark rebuilt not inverted (`11`), calm variant (`23`), contrast, CLS, console |
| `<vp>-still` | reduced motion, every animation and transition off | still-frame test |
| `<vp>-focus-NN` | Tab forward then Shift+Tab back through every control | indicator visible (2.4.7), not covered by sticky UI (2.4.11) |
| `reflow-320` | 320 CSS px wide, no mobile emulation | no horizontal scroll (1.4.10), offenders named |
| `<vp>-zoom200` | root font size doubled | text clipped or cut by ellipsis (1.4.4); px-sized text listed |

## The still-frame test

The hero, frozen, must stand on its own: headline, supporting line and primary action visible,
layout final. Text counts as hidden at rest when it sits at opacity ~0, `visibility: hidden`,
collapsed by a transform (`scale(0)`), clipped away (clip-path, a mask), or painted in the colour
of a solid backdrop. Text over an image, a gradient or gradient-clipped text is not judged by
arithmetic: it is listed under `needsEyes` for a look at the capture. Fix by making the rest
state the visible one and animating *from* an offset, never *to* visibility.

## Critique grid (same rows, every capture, every round)

| Row | Look at | Pass |
|---|---|---|
| Hierarchy | squint: what wins first, second, third? | the primary message and action win, in that order |
| Density | content vs space on both widths | fits the DENSITY dial; no empty fold, no crammed mobile |
| Anti-default tells | scan against `81` | none unconsidered; a kept one is justified |
| Contrast | `lowContrast`, then eyes on `needsEyes` / `contrastNeedsEyes` | ≥4.5:1 text, ≥3:1 large text and UI, light and dark |
| Errors | `consoleErrors`, `failedRequests` | none |
| Stability | `cls`, `hScroll` | CLS ≤0.1, no horizontal scroll |
| Keyboard and zoom | focus captures, `reflow`, `zoom` | ring on every stop, nothing covered, no 320 scroll, no clipped text |

Each problem becomes a finding record (`52` §1): rule id, proof (capture file + region, or the
`report.json` entry), why here, one fix, verify. Priority comes from `52` §5 only.

```text
F2 [P0] WCAG 2.4.11 — desktop-focus-14.png, header
  Proof: "Pricing" link fully covered by header.site (report.json focus.obscured)
  Why here: the walk reaches it under the sticky header on the primary path
  Fix: html { scroll-padding-top: var(--header-h) }
  Verify: rerun --checks focus; obscured list empty
```

## The loop (at most 3 rounds)

1. Capture, critique every capture, list findings by priority.
2. Fix every P0 and P1. Leave P2/P3 until they are gone.
3. Recapture into a new folder (`r2`, `r3`), critique again.

Stop when a round has no P0 and no P1. After round 3 stop anyway, report what is left, and
pre-flight fails while a P0 or P1 remains; propose the structural change instead of more tweaks.

## Without a browser

Pre-flight fails closed. With no browser anywhere the project allows code to run: say so, run only the
checks the code proves (`52` §3), report the pre-flight as **failed on I**, and hand the work
over only as a draft labelled **"not visually verified"**. Never write "looks good" about an
unrendered screen. Script runs but images cannot be viewed: use `report.json`, and say the
hierarchy, density and tells rows were not reviewed.

## Framework notes

Plain HTML: point the script at the file. React, Vue, Svelte: build, capture the preview server,
not the dev overlay. Server templates (PHP, Python): the rendered route with realistic data. htmx:
a URL that renders the swapped state.

## Report

Rounds · captures folder · findings left by priority · still-frame result · flags from
`report.json` · or "not visually verified" with the reason and "pre-flight failed on I".
