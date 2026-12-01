---
name: design-moodboard
description: >
  Explore how a product could look before building it. From a brief, produce three contrasting
  visual directions as self-contained HTML boards rendered from tokens (OKLCH palette with
  checked contrast pairs, type in use, space, shape and depth, real components, at most one
  accent, imagery in words, voice samples), capture them side by side in a browser, and write the
  chosen direction (or a blend) to DESIGN.md. Use when the user asks for a moodboard, style
  directions, a visual exploration, "show me options", "planche de tendances", or when a new
  product has no DESIGN.md and the brief leaves the look open. In a redesign it adds a
  current-state board extracted from the live site.
license: MIT
metadata:
  project: atelier
  version: "0.6.1"
---

# Design moodboard — three directions, then one decision

A moodboard here is not a collage of pictures found online. It is three small design systems,
each rendered as one HTML page from its own tokens, so the user compares real buttons, fields,
tables and alerts in real type and color, in light and dark, and picks with evidence. The pick
becomes `DESIGN.md`, which every later Atelier step builds on.

Files: `references/directions.md` (how to make three directions that really differ, how to
present and blend) · `references/direction-spec.md` (the JSON each board is built from) ·
`scripts/moodboard.mjs` (check, build, current, sheet, design-md; no dependency).
Engine modules: `../design/references/`.

## Protocol

0. **Read the memory** (`../design-memory/SKILL.md`, read mode). A fresh `DESIGN.md` means the
   look is decided: make a moodboard only if the user wants to revisit it, and then the current
   tokens are board zero. `PRODUCT.md` gives audience, jobs, constraints and language.
1. **Read the brief** (`../design/references/00-brief-read.md`): one-line design read, dials.
   Collect real content from the brief: a headline, an item the product lists, a form field, an
   error, an empty state, three figures. In the product's language.
2. **Plan three directions** (`references/directions.md`). Each is a credible answer to the
   brief; they differ on at least four of the six axes. Derive every value from the brief, never
   from a house look (`../design/references/81-anti-defaults.md`).
3. **Write one spec per direction** (`references/direction-spec.md`): tokens, fonts, dials,
   voice, content, imagery in words, and at most one accent from `43-accents`.
4. **Check** — `node scripts/moodboard.mjs check moodboard/*.json`. Every contrast pair must
   pass in light and dark; tune lightness until it does. A direction that fails is not shown.
5. **Build, then capture.** Building the boards needs only Node and writes plain HTML files: do it
   as part of the request, without asking first (ask only before installing anything). Capturing
   needs a browser, wherever the project runs code: locally with Playwright installed, in its official Docker image, in CI or on the project's test server — follow the project's own rules (AGENTS.md, CLAUDE.md) on where code may run:

   ```sh
   # build: Node only. capture/sheet: playwright installed (or its image mcr.microsoft.com/playwright:v<version>-noble)
   node moodboard.mjs build moodboard/*.json --out .atelier/moodboard --font-root node_modules
   for id in a b c; do node visual-capture.mjs .atelier/moodboard/$id.html --hero .mb-hero \
     --out .atelier/moodboard/captures/$id; done      # ../design/scripts/visual-capture.mjs
   node moodboard.mjs sheet .atelier/moodboard        # contact-sheet.html + contact-sheet.png
   ```

   Open font files only from a licensed local source (the project's fonts, or OFL packages such
   as `@fontsource/*` installed where you build); the board inlines them. Then **look at the
   PNGs** and critique them on the grid of `../design/references/84-visual-check.md`. Fix every
   P0 and P1 (at most 3 rounds). No browser available: still build and present the boards (they open in any browser), say they were not captured, and label them "not visually verified".
6. **Present** the contact sheet and, per direction, one short paragraph: what it says about
   the product, what it costs to build, what it risks. Recommend one if asked, with the reason
   from the brief. The user chooses; never pick silently.
7. **Record the decision.** `node moodboard.mjs design-md moodboard/b.json --out DESIGN.md
   --product "<name>"` writes the header, the prose and the evidence ledger in the
   `design-memory` schema, mode **decided**. A blend is a new spec (`kind: "blend"`), checked and
   captured like the others before it is written. Put the dials in `PRODUCT.md`. Then build with
   the `design` skill.

## Redesign mode

Before proposing, extract the live site with `../design-memory/scripts/extract-url.mjs` (or read
its fresh `DESIGN.md`), then `node moodboard.mjs current evidence.json --out moodboard/current.json
--lang fr`. The current board shows only promoted values; missing roles say "not found". It
leads the contact sheet, so every direction is read as a change from today. In preserve mode
(`../redesign/SKILL.md`) each direction keeps the brand anchors (logo color, wordmark face) and
says which ones it moves. A current board never becomes a DESIGN.md: that is URL mode's job.

## Rules

<!-- id: MB-THREE-CREDIBLE -->
- Three directions, each one you would defend for this brief. No strawman to make another win.
<!-- id: MB-REALLY-DIFFERENT -->
- Each pair of directions differs on at least four of the six axes in `references/directions.md`.
<!-- id: MB-PAIRS-PASS -->
- Every listed contrast pair passes in light and dark before a board is shown (`check` exits 2).
<!-- id: MB-REAL-CONTENT -->
- Boards use the brief's own content, in the product's language. No lorem ipsum, no "Card title".
<!-- id: MB-SELF-CONTAINED -->
- A board makes no network request: inline CSS, fonts inlined from local files, a CSP that
  forbids the rest. A missing font file is reported and the board shows the fallback it got.
<!-- id: MB-ONE-ACCENT -->
- At most one accent per direction, from `../design/references/43-accents.md`, within its MOTION
  budget, with the reduced-motion variant first and no endless loop.
<!-- id: MB-NO-SCRAPED-IMAGES -->
- Imagery is described in words. No image is generated unless the project already has an image
  tool and the user asks; user references go in `moodboard/refs/` and are cited, never copied
  from other sites into the board.
<!-- id: MB-LOOKED-AT -->
- Nobody is shown a board that was not rendered and looked at, unless it is labelled "not
  visually verified".
<!-- id: MB-DECISION-RECORDED -->
- The chosen direction is written to `DESIGN.md` (mode decided) with one ledger row per token;
  the first build re-rates it in repository mode.

## Framework notes

Boards are plain HTML whatever the stack, so they compare looks, not code. After the decision,
the tokens map to the stack through `DESIGN.md`: CSS custom properties for plain HTML, server
templates (PHP, Python) and htmx; a Tailwind `@theme` block; a theme object for React, Vue or
Svelte component libraries (`../design/references/10-tokens.md`, `70-component-libs.md`).

## Output

Contact sheet (PNG and HTML) · one row per direction: name, what sets it apart, check result,
accent, risks · the captures folder and `report.json` flags · after the choice, `DESIGN.md`.
