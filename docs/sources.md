# Sources — the credible origins behind Atelier's rules

Atelier synthesizes the grounded parts of the design-skill landscape and primary a11y/tooling
sources (verified 2026-07-21). Star counts are popularity, not correctness — weight credentialed
authors and primary specs over stars.

## Design-skill genre (studied, selectively mined)

| Source | License | Taken | Left |
|---|---|---|---|
| Leonxlnx/taste-skill | MIT | dials, brief-read, anti-defaults, pre-flight | 87 KB monolith, em-dash folklore, pseudo-random |
| Emil Kowalski / skill (animations.dev) | — | sub-300ms motion ceiling, motion craft | — |
| pbakaus/impeccable | — | tinted neutrals, concentric radii | — |
| addyosmani/agent-skills | — | semantic tokens, 320/768/1024/1440 breakpoints, perf | — |
| **vercel-labs/web-interface-guidelines** | **MIT** | **APCA, ≥24/44px targets, iOS 16px zoom, concentric radii, hue-tinted neutrals** | — |
| vercel-labs writing-guidelines | MIT | em-dash-as-punctuation (grounded form only) | totalizing "AI tell" version |
| raunofreiberg/interfaces | — | ≤200ms interactions, box-shadow focus rings, no disabled tooltips | — |
| Toss design-system rule | — | weight-before-size, no pure-black text, rebuild-dark-not-invert | — |
| v0 (system-prompt leak) | unofficial | 3–5 colors, ≤2 families, avoid gradients, no default purple | (leaked provenance — used as restraint heuristic) |
| shadcn/ui | MIT | gap-not-space, semantic-colors-not-raw | — |
| contains-studio/agents | — | full state coverage (default/hover/…/empty/error) | — |
| nextlevelbuilder/ui-ux-pro-max | MIT | taste-as-retrieval architecture idea | — |

**Inspirations (ideas only; no text, code, rubric wording or examples taken):** pbakaus/impeccable
(Apache-2.0) and pbakaus/radiant (MIT) for the idea of rendering and critiquing one's own output;
ibelick/skills `improve-ui` (MIT) for the idea that a review finding needs proof and a plan an
outside agent can carry out. The rules, checks, wording and scripts in `52`, `53` and `84` are
Atelier's own, grounded in the primary sources below.

## Accessibility (primary)

- WCAG 2.2 (W3C Rec) — the 2.2 additions: 2.4.11, 2.4.13, 2.5.7, 2.5.8, 3.2.6, 3.3.7, 3.3.8;
  4.1.1 removed. WAI-ARIA APG (patterns + keyboard).
- axe-core 4.12 (MPL-2.0), ~100 rules, ~57% issue coverage by volume (Deque, 2021).
- WebAIM Million 2026: 95.9% of home pages with detectable failures, avg 56 errors/page;
  low-contrast 83.9%, missing alt 53.1%, missing labels 51%; ARIA pages ~40% more errors.
- Screen Reader Survey #10: JAWS 40.5% / NVDA 37.7% / VoiceOver 9.7%.
- ADA Title II digital deadlines (DOJ IFR, 2026-04): 2027-04-26 (pop ≥50k), 2028-04-26 (<50k).

## Review method (primary)

- W3C ACT Rules Format 1.0 (Rec, 2019): a test rule states its applicability and its
  expectations; basis for "proof the rule applies here" in `52`.
- W3C EARL 1.0 outcomes (passed, failed, inapplicable, cantTell, untested): basis for the
  `n/a` / `unchecked` split in `51` scoring.
- WCAG-EM 1.0 (W3C Note): record the evaluated sample and the evidence per check; basis for
  stating base commit and evidence kind in every report.
## Motion and accents (primary, checked 2026-11-30; used by `43`)
- WCAG 2.2: 2.2.2 Pause, Stop, Hide (auto-moving content over 5 s needs a pause); 2.3.1 three
  flashes; 2.3.3 Animation from Interactions (AAA, basis for reduced-motion parity).
- Media Queries Level 5: `prefers-reduced-motion`, `hover`, `pointer` (fine pointers only).
- CSS View Transitions Level 1 (same-document) and Level 2 (`@view-transition` cross-document).
- CSS Properties and Values API (`@property`, typed custom properties that interpolate);
  CSS Masking (`mask-composite`); Scroll-driven Animations (`animation-timeline`).
- MDN: `Intl.NumberFormat`, `inert`, SVG `pathLength`, Web Animations.
- web.dev metric definitions: CLS ignores shifts within 500 ms of user input; LCP ignores
  elements painted at opacity 0 until they become visible.
- Recipes in `43-accents-recipes` are our own; every one has a demo in `docs/demos/accents/` captured with
  Playwright (Chromium) in normal and reduced motion.

## Design systems / component libs (primary, mid-2026)

- shadcn/ui CLI 4.x (MIT) — Base UI default base; llms.txt + MCP + registry API.
- Radix `radix-ui` 1.6.x (MIT, WorkOS) — no llms.txt/MCP. Base UI `@base-ui/react` 1.x (MIT,
  GA 2025-12) — llms.txt. React Aria Components 1.19 (Apache-2.0) — most rigorous a11y.
- Mantine v9 (MIT, React 19.2+) — llms-full.txt + MCP. Ark UI 5.x / Chakra v3 / Panda — llms.txt + MCP.
- Fluent 2 `@fluentui/react-components` v9 (MIT, Griffel). Carbon v11 `@carbon/react` (Apache-2.0)
  — llms.txt + Carbon MCP (preview). Shopify Polaris — web components (`s-*`, CDN); React Polaris
  DEPRECATED/archived; `@shopify/dev-mcp`.

## Tooling (primary, mid-2026)

- Tokens: W3C DTCG (stable 2025.10); Style Dictionary 5.x.
- Design memory: open DESIGN.md format (google-labs-code/design.md `docs/spec.md`, version `alpha`:
  YAML tokens + canonical sections); CSS Color 4 (OKLab/OKLCH conversion); CSSOM
  (`getComputedStyle`, `CSSStyleSheet.replaceSync`) for URL-mode agreement checks.
- Lint: Stylelint 17 + `stylelint-declaration-strict-value` + `stylelint-value-no-unknown-custom-properties`;
  `eslint-plugin-better-tailwindcss`. No generic "design-tokens" plugin exists — assemble it.
- a11y CI: `@axe-core/playwright`, `@storybook/addon-a11y` (`test:'error'`), `jest-axe`, pa11y-ci,
  Lighthouse 13 / `@lhci/cli`.
- Visual regression: Playwright `toHaveScreenshot()`, Chromatic, Argos. (Lost Pixel/Wraith/BackstopJS
  dead or stale.) Determinism: disable animations, hide carets, force reduced-motion, freeze clock.
- Fonts/CLS: `font-display: optional` avoids swap-CLS; metric-override fallbacks / next/font;
  font swaps count toward CLS (good ≤0.1).
- Visual check (`84`): Playwright docs (browser contexts with `colorScheme` / `reducedMotion`
  emulation, screenshots, official Docker image); W3C Layout Instability API (`layout-shift`
  entries) and the web.dev CLS definition (largest session window, 1 s gap, 5 s cap); W3C
  Largest Contentful Paint API; WCAG 2.2 relative luminance and contrast ratio (1.4.3, 1.4.11);
  MDN `prefers-color-scheme`, `prefers-reduced-motion`, `Document.getAnimations()`. Focus walk,
  reflow and text zoom: WCAG 2.2 Understanding docs for 2.4.7 Focus Visible, 2.4.11 Focus Not
  Obscured (Minimum), 1.4.10 Reflow (320 CSS px) and 1.4.4 Resize Text (200 %); MDN
  `Document.elementFromPoint()`, `scroll-padding`, `clip-path`, `visibility`.
- Focus rings (`14`, `20`, `22`): CSS Color Adjustment Module Level 1 (`forced-colors`, which
  forces `box-shadow` to none and keeps `outline`, transparent ones painted); MDN `outline`,
  `outline-offset`, `forced-colors`; WCAG 2.2 Understanding 2.4.13 Focus Appearance.

## Motion (primary, 2026-11)

- CSS Easing Level 2 (`linear()`), CSS Transitions (reversing a transition shortens it), Web
  Animations (`animate()`, `commitStyles()`), View Transitions Level 1–2, Scroll-driven
  Animations, Media Queries Level 5 (`prefers-reduced-motion`, `hover`, `pointer`): W3C specs
  and MDN. WCAG 2.2: 2.2.2 Pause, 2.3.1 Three Flashes, 2.3.3 Animation from Interactions (AAA).
- Spring model in `tools/spring-linear.mjs`: textbook damped harmonic oscillator, our own
  parameterisation (visual duration + bounce) and fitting.
- Motion docs (motion.dev): `motion/react`, `LazyMotion` + `m`, `MotionConfig reducedMotion`.
- GSAP Standard No Charge licence (gsap.com/standard-license, read 2026-11-30): free incl.
  plugins; prohibits visual no-code animation tools competing with Webflow.

- Moodboard (`design-moodboard`): CSS Color 4 (OKLCH → OKLab → linear sRGB, gamut), WCAG 2.2
  relative luminance and contrast ratio (1.4.3, 1.4.11, 2.4.13) and 2.2.2 (no auto-moving content
  over 5 s); CSS Fonts 4 `font-family` syntax (a name that is not an identifier sequence must be
  quoted); CSP Level 3 (`default-src 'none'` in a meta element); ECMA-402 `Intl.NumberFormat`;
  CSS Properties and Values API (`@property`) and CSS Masking (`mask-composite`) for the sample
  accents; SIL Open Font License 1.1 for embedded sample fonts (Fontsource packages).

## Multi-CLI loading (primary)

- Agent Skills spec (agentskills.io): SKILL.md < 500 lines / < 5k tokens, references one level
  deep, `name`+`description` required. Progressive disclosure is spec-mandated.
- Discovery: Claude Code reads only `.claude/skills/`; Codex/Gemini/Antigravity/Cursor read
  `.agents/skills/`. Bridge via junctions. AGENTS.md capped small (Codex truncates at 32 KiB).

_Note: version-specific facts drift. Prefer each library's live llms.txt/MCP over this file for
current specifics; this records provenance, not a frozen truth._
