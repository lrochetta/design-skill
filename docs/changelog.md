# Changelog — Atelier

## 2026-12-01 — v0.6.2 (review catches render checks)

- `design-review` description now covers requests about how a page or screen actually looks or
  renders on a phone and on a wide screen, or what is off in its layout. Found by the BMAD+
  activation measurement: on haiku such a request opened no skill (0/4), while larger models
  routed it to design-review.

## 2026-12-01 — v0.6.1 (portable instructions)

- The skills no longer assume a remote server: building moodboards needs only Node and happens
  as part of the request; capturing and checking use a browser wherever the project allows code
  to run (local Playwright, Docker, CI or a test server), following the project's own rules.
  Found in a real Claude Code trial, where the agent stopped to ask before rendering.

## 2026-12-01 — v0.6.0 (Atelier remembers and measures)

- **`design-memory` skill**: writes and reads `DESIGN.md` (OKLCH tokens in a YAML header compatible
  with the open design.md format, with an evidence table: role, value, source, scope, recurrence,
  confidence) and `PRODUCT.md` (who, jobs, constraints); read at step 0 of design, design-review and
  redesign; stale-context check. URL mode (`design-skill-extract`) keeps a value only when computed
  style agrees with loaded CSS or it recurs; http(s) only, private and link-local addresses refused.
- **`design-moodboard` skill**: three contrasting directions from a brief, each a self-contained
  HTML board (palette with contrast pairs, type in use, real components, at most one accent from
  `43`, voice samples), captured on the VPS and compared on a contact sheet; the chosen direction is
  written to `DESIGN.md`; redesign mode extracts a "current state" board. No network, no scraped images.
- **Detector** (`design-skill detect`, `design-skill-detect`): 30 source checks tied to `AD-`/`PF-`
  ids for HTML, CSS, JSX/TSX, Vue, Svelte, Astro and server templates; text, JSON or SARIF; exit 2 on
  findings; dated waivers with a stale-waiver report.
- **Steering verbs** (`references/steer/`): amplify, soften, strip, edge-proof, plain-words, fit.
- **Quality of the engine itself**: size budget per reference checked in CI, good/bad fixtures per
  detector rule, id coverage test, packed-tarball test of every bin, CI on Node 18/20/22 plus a
  browser job; focus rings survive forced colors.

## 2026-12-01 — v0.5.0 (Atelier moves right)

- **`42-motion-craft`**: one decision table for CSS, WAAPI, Motion and GSAP, usable in any stack;
  the lifecycle rule (create after mount, cancel on teardown, scope to a root) for plain HTML,
  htmx, server templates, React, Vue and Svelte; interruption from the current state; triggered vs
  scroll-coupled effects.
- **Springs as CSS tokens (`40`)**: defined by visual duration and bounce, exported as `linear()`
  with a `cubic-bezier()` fallback by our own generator (`tools/spring-linear.mjs`); bounce limits,
  exits shorter than entries and never bouncing, a capped stagger.
- **Reduced motion replaces, it does not kill (`23`)**: movement becomes a short fade; hover only
  for fine pointers; press usable from the keyboard; no scroll hijacking.
- **`43-accents` + `43-accents-recipes`**: an accent budget tied to the MOTION dial (none on dense
  product surfaces, forms, settings, tables, errors, billing, danger zones) and 8 vetted accents in
  plain CSS/JS with reduced-motion and no-JS fallbacks; demo pages and `evidence.json` (CLS, console,
  requests, axe) in `docs/demos/accents/`.
- **New anti-defaults (`81`)** with stable `AD-*` ids, mechanical motion checks `PF-MOTION-*` in
  `80`, Stylelint and runtime probe in `82` §6; GSAP licence note (free with plugins, not open
  source, Webflow no-code clause) in `41`.

## 2026-11-30 — v0.4.0 (Atelier sees and proves)

- **Visual check (`84-visual-check`, `scripts/visual-capture.mjs`)**: render what was built in a
  browser (Playwright in Docker), capture 390 and 1440 px in light, dark and reduced motion, then
  critique on a fixed grid (hierarchy, density, anti-defaults, effective contrast, console, layout
  shift), at most 3 rounds. Still-frame hero test, focus walk (2.4.7, 2.4.11), reflow at 320 px
  (1.4.10) and 200 % text (1.4.4). Without a browser the preflight fails on I and the work leaves
  only as a draft labelled "not visually verified". Fixtures and runner in `tests/visual-check/`.
- **Evidence-based review (`52-review-evidence`, `53-fix-handoff`)**: every finding carries a rule
  id, proof that it applies to this screen, why it matters here, one fix and how to verify; a
  counter-check pass tries to disprove each finding; one P0–P3 scale for 51, 52 and 84; rubric
  scores 0–4 with a rescaled total; "nothing proven" instead of noise. File mode (one line per
  finding) and a work order another agent can execute without the review conversation.
- Pack-design adapter, router, coverage matrix and sources updated; inspirations credited as ideas
  only.

## 2026-11-30 — v0.3.0 (work items, no-data-loss redesigns, content on arrival)

- **New module `3D-work-items`** (resolves the `3D` reference already made by `3C`): one card per
  alert, task, notification or deadline; severity by rail + icon + word; actions as in-card buttons
  with intent color tokens; obligations (renewals, cost lines) readable on the spot; back-office
  object screens fit 1366 × 768 with tabs, search and filters on every data view.
- **`redesign`**: written content inventory before any change, ticked line by line after; no
  element may vanish; new rule "No data loss".
- **`35-states`**: rule 7, the main content shows on arrival, no "Load" button.
- **`design-review`**, **`80-preflight`** (C, C3, C4), **`31-dashboard-dataviz`** and the `design`
  router check and route to the new rules.

## 2026-07-22 — v0.2.1 (trusted-publishing rail verification)

- First release published via the **OIDC Trusted Publisher** rail (GitHub Actions → npm, no token).
  Confirms `gh release create` → `.github/workflows/publish.yml` → `npm publish` end-to-end.

## 2026-07-22 — PUBLISHED

- **npm**: `design-skill@0.2.0` live → https://www.npmjs.com/package/design-skill (published via
  `npm login`, account `laurent.rochetta`). `npx design-skill link` works.
- **GitHub**: https://github.com/lrochetta/design-skill (public, MIT).
- **Trusted Publishing**: OIDC workflow `.github/workflows/publish.yml` in place; future releases
  publish tokenless once the trusted publisher is configured on npmjs.com (org `lrochetta`, repo
  `design-skill`, workflow `publish.yml`).

## 2026-07-22 — v0.2.0 (completeness pass + standalone packaging)

**Packaging (standalone public-repo ready):** added `package.json` (bin `atelier-design`, `files`
whitelist), `bin/atelier.mjs` — a **cross-OS Node linker** (Windows junctions without admin;
macOS/Linux symlinks; `link`/`unlink`/`--project`/`--dry`; idempotent) replacing the Windows-only
`gen-links.ps1` (kept as no-Node fallback). Added `.gitignore` + MIT `LICENSE`. README rewritten
for `npx atelier-design link`, `npx skills add` ecosystem install, and the BMAD+ channel. The repo
root is `atelier/`; all R&D lives above it in the portfolio and is out of the repo by construction.
Verified: Node linker recognizes junctions made by the PS script (realpath match) → both installers
interoperate.

### Completeness-critic pass — gap closure

An adversarial completeness-critic (fresh taxonomy agent) audited the 38-module set against the
goal "build/review/redesign *any* interface". Closed the flagged gaps — **+7 modules → 45**:

- `15-iconography` · `16-imagery` (foundations that were missing)
- `3A-ai-native-ui` (chat/streaming/agentic — the #1 modern gap) · `3B-commerce-checkout` ·
  `3C-settings-account` (ubiquitous surfaces that were unowned)
- `73-handoff-qa` (design→code parity — the missing spine of `design-review`)
- `83-ethics-consent` (dark-pattern taxonomy + GDPR/cookie consent — relevant to the GRC portfolio)

Deepened: `10-tokens` (multi-brand/theming), `33-forms` (forms-at-scale: dynamic/wizard/autosave).
Router updated (decision tree + routing table + sibling-skill cross-links + declared-second-wave
note so deferred domains — governance, measurement, spatial/3D, sound — are named, not silently
absent). Pre-flight extended (assets C2, ethics/consent F2, handoff parity). Cross-linked the
sibling `dataviz` skill from `31`.

## 2026-07-21 — v0.1.0 (initial scaffold + core modules)

Created the cross-CLI design engine from scratch in `_design-skills/atelier/`.

**Architecture**
- SSOT in `skills/` (`.agents`-style, spec-compliant Agent Skills). Progressive disclosure:
  thin router `design/SKILL.md` + ~35 on-demand reference modules.
- Cross-CLI bridge via `adapters/gen-links.ps1` (Windows junctions, no admin; Claude Code +
  Codex + Gemini + Antigravity + Cursor).
- `AGENTS.md` kept < 8 KB (facts + routing only) to dodge Codex's 32 KiB truncation.
- BMAD+ `pack-design` (Atelier) wrapper staged in `adapters/bmad-pack/`.

**Skills**
- `design` (router), `design-review` (audit), `redesign` (overhaul).

**Reference modules (written with real content)**
- Router + `00-brief-read` + `00-decision-tree`.
- Foundations `10`–`14` (tokens, color/OKLCH/APCA, typography, space/grid, shape/elevation).
- Accessibility `20`–`23` (WCAG 2.2, ARIA/APG, keyboard/focus, motion-a11y).
- Surfaces `30`–`39` (landing, dashboard/dataviz, tables, forms, auth/onboarding, states,
  nav/IA/search, feedback/overlays, mobile/native, email).
- Motion `40`–`41`, UX process `50`–`51`, content `60`–`61`.
- Implementation `70`–`72` (component libs 2026, CSS 2026, frameworks).
- Quality `80`–`82` (pre-flight, anti-defaults, quality gates), brand `90`.
- Presets: minimalist, brutalist, soft-editorial, premium-dense.

**Workflows**
- `new-surface`, `design-review`, `redesign`, `token-setup`.

**Docs**
- `coverage-matrix` (vs the landscape, ⭐ gaps), `sources` (credible provenance), this changelog.

**Grounding** — synthesized from a multi-agent research sweep (2026-07-21): the taste-skill
landscape, multi-CLI loading mechanics, primary a11y sources (WCAG 2.2, axe-core, WebAIM Million
2026), design-system state (shadcn/Radix/Base UI/React Aria/Mantine/Fluent/Carbon/Polaris), and
CI tooling (Stylelint, axe/Playwright/Lighthouse, visual regression).

### Next
- [ ] Wire `pack-design` into `BMAD+/registry.yaml` + `role-triggers.yaml` + regenerate (on confirmation).
- [ ] Run `gen-links.ps1` on this machine; add to `machine-config/deploy/deploy.ps1`.
- [ ] Register in `_design-skills/INDEX.md`, `_brain/agents/registry.md`, `_brain/memory/patterns.md`.
- [ ] Optional: a `dataviz` cross-link and a `71`/`82` deep-dive refresh from live llms.txt.
