# 82 — Quality gates (automate the checkable)

Taste enforcement is a bottleneck: an agent generates faster than a human reviews. Move the
mechanical checks into CI so review focuses on judgment. Everything here is real tooling with
real config. Versions are mid-2026 — verify before pinning.

## 1. Accessibility in CI (axe-core)

- **axe-core 4.12** (MPL-2.0) is the engine — ~100 active rules, catches **~57% of issues by
  volume** (Deque, 2021). Necessary, never sufficient; keep the manual pass (`20`).
- **Playwright:** `@axe-core/playwright` — the canonical gate:
  ```js
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
  ```
  `waitFor()` the page into its state before `analyze()` (color-contrast is render-dependent →
  flaky otherwise). For a baseline of known issues, snapshot violation **fingerprints**
  (`{rule, targets}`), not the whole array.
- **Gate by impact:** filter to `serious` + `critical` to start, ratchet to zero.
- **Component tests:** Storybook `@storybook/addon-a11y` with `parameters.a11y.test: 'error'`
  (`'todo'` only warns, **produces no CI failure**) run via `@storybook/addon-vitest`. Note it
  disables the `region` rule for isolated components — page-level rules still need a full-page
  axe run.
- Unit: `jest-axe` / `vitest-axe` (`toHaveNoViolations`). Cypress: `cypress-axe`.
- **Real-world context** (why this matters): WebAIM Million 2026 found **95.9%** of home pages
  had detectable WCAG failures, avg **56 errors/page**; low-contrast (83.9%) and missing alt/
  labels dominate. Pages with ARIA averaged **~40% more** errors — reinforcing "no ARIA beats
  bad ARIA" (`21`).

## 2. Lighthouse / Core Web Vitals

- **Lighthouse 13** accessibility score = weighted average of binary axe-based audits (ARIA +
  names/labels ≈ 65% of the category; `color-contrast` weight 7). **100 ≠ accessible** — it's a
  subset. Use as a floor, not proof.
- **CI:** `@lhci/cli` assertions:
  ```jsonc
  { "ci": { "assert": { "assertions": {
    "categories:accessibility": ["error", { "minScore": 0.9 }],
    "resource-summary:font:count": ["error", { "maxNumericValue": 2 }]
  }}}}
  ```
  Levels `off|warn|error`. Note LHCI bundles an older LH; font-perf audit id migrated
  `font-display` → `font-display-insight`. Budgets left LH core in v12 — use LHCI's
  `assert.budgetsFile` (KB in the budget file, **bytes** in inline `resource-summary:*`).
- **CWV targets** (design constraints): LCP ≤2.5s, INP ≤200ms, **CLS ≤0.1**. Font swaps and
  unsized images count toward CLS (`71`).
- Alternatives: **pa11y-ci** (`standard: WCAG2AA`, `threshold` per-URL, runners htmlcs+axe),
  **Unlighthouse** (site-wide).

## 3. Design-token / drift linting (no raw values)

There is **no generic "design-tokens" lint plugin** in 2026 — assemble it:

- **Stylelint 17** + `stylelint-config-standard`:
  - `color-no-hex` + `color-named: "never"` — ban raw colors.
  - `scale-unlimited/declaration-strict-value` (`stylelint-declaration-strict-value`) — **force
    values to come from tokens/`var()`** for chosen properties (color, spacing, etc.). This is
    the token-enforcement workhorse. Options: `ignoreValues`, `ignoreFunctions`, `expandShorthand`.
  - `@csstools/stylelint-value-no-unknown-custom-properties` — catch typo'd/undefined tokens.
  - `unit-allowed-list` — restrict units.
- **Tailwind:** `eslint-plugin-better-tailwindcss` (recommended over the older
  `eslint-plugin-tailwindcss`) — class order, unknown/conflicting/deprecated classes; +
  `prettier-plugin-tailwindcss` for order. `@eslint/css` can lint CSS but **cannot** enforce
  tokens or ban hex.
- **JSX inline styles / hex:** ESLint `no-restricted-syntax` custom rule or a regex grep
  backstop — no maintained ready-made plugin exists.
- Emit tokens with **Style Dictionary 5.x** from **DTCG** source (`10`); Figma **"Check designs"**
  (GA 2026-06) flags hardcoded color/text/radius/spacing at the design end.

## 4. Visual regression (catch unintended visual change)

- **Playwright `toHaveScreenshot()`** (free, in-repo baselines): `animations: 'disabled'`
  (default) + `caret: 'hide'` + `reducedMotion: 'reduce'` context for determinism; `maxDiffPixelRatio`
  / `threshold` (YIQ, default 0.2) to tune; `--update-snapshots` to refresh. Use `page.clock` to
  freeze time-based UI.
- **Chromatic** (Storybook, hosted): `diffThreshold` (0.063 default), auto-pauses animations,
  TurboSnap (`--only-changed`) to bill only changed stories. Free 5k snapshots/mo.
- **Argos** (open-core, Playwright/Storybook): `stabilize` on by default (pauses gifs, hides
  carets, waits for fonts/images). Free 5k/mo.
- Avoid dead tools: **Lost Pixel** (repo archived 2026-04), **Wraith** (archived), **BackstopJS**
  (stale). **Percy** alive (BrowserStack). **reg-suit** alive (self-host + S3/GCS).
- Determinism is the whole game: disable animations, hide carets, force reduced-motion, wait for
  fonts/images, freeze the clock — or every run is a false positive.

## 5. Component-usage / DS adoption

- **Omlet** (`@omlet/cli`) or `react-scanner` to measure which design-system components are used
  vs bespoke — surfaces drift (teams re-styling instead of composing, `70`).

## 6. Motion checks (the `PF-MOTION-*` ids of `80`)

Works on any stack: static checks read the CSS/JS sources, the runtime probe reads the built page.

- **Tokens and `transition: all`** (`PF-MOTION-TOKENS`, `PF-MOTION-PROPS`) — Stylelint:
  ```json
  { "plugins": ["stylelint-declaration-strict-value"], "rules": {
    "scale-unlimited/declaration-strict-value": [
      ["/^(transition|animation)-(duration|delay|timing-function)$/"],
      { "expandShorthand": true, "ignoreFunctions": false,
        "ignoreValues": ["0s", "0ms", "auto", "linear", "initial", "inherit", "unset"] } ],
    "declaration-property-value-disallowed-list": { "/^transition(-property)?$/": ["/\\ball\\b/"] }
  } }
  ```
  `expandShorthand` makes it read `transition`/`animation` shorthands (`auto` is the duration of a
  scroll-driven animation). A computed delay such as the capped stagger goes through a custom
  property first (`--delay: min(…)`, then `transition-delay: var(--delay)`), so the declaration
  stays a token. Backstop for one-off easings: `grep -rn "cubic-bezier(" src` must hit the token
  file only.
- **Reduced-motion gate** (`PF-MOTION-REDUCED`) — files that animate but never mention it:
  `grep -rlE "@keyframes|transition:|animation:|\.animate\(" src | xargs -r grep -L prefers-reduced-motion`
  → empty list expected.
- **Debug markers** (`PF-MOTION-DEBUG`) — `grep -rnE "markers: *true|GSDevTools|showMarkers" src dist`
  → no hit; add the debug helpers of the library in use.
- **Runtime probe** (`PF-MOTION-LOOP`, `PF-MOTION-PROPS`, `PF-MOTION-REDUCED`) — Playwright,
  run once per viewport height (scroll by `innerHeight`) and again in a
  `newContext({ reducedMotion: 'reduce' })`; trigger hovers/toggles first, since a transition
  exists only while it runs:
  ```js
  const ok = ['transform','translate','scale','rotate','opacity','clip-path','filter'];
  const meta = ['offset','computed-offset','easing','composite'];
  const anims = await page.evaluate(([ok, meta, waivers]) => document.getAnimations().map(a => {
    const el = a.effect?.target, r = el?.getBoundingClientRect();
    const kebab = (p) => p.startsWith('--') ? p : p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
    const props = (a.transitionProperty ? [a.transitionProperty]
      : [...new Set(a.effect.getKeyframes().flatMap(Object.keys))]).map(kebab).filter(p => !meta.includes(p));
    const waived = waivers[el?.closest('[data-motion-accent]')?.dataset.motionAccent] ?? [];
    return { loop: a.effect.getTiming().iterations === Infinity,
      inView: !!r && r.bottom > 0 && r.top < innerHeight,
      essential: !!el?.closest('[data-motion-essential]'),
      off: props.filter(p => !ok.includes(p) && !waived.includes(p)) };
  }), [ok, meta, WAIVERS]);
  const loops = anims.filter(a => a.loop && a.inView && !a.essential).length;
  // default context: loops <= 1; reduce context: loops === 0; every a.off empty
  ```
  Mark an active spinner or progress bar with `data-motion-essential` so it is counted apart.
  Chromium leaves registered custom properties out of `getKeyframes()`: also read the properties of
  the matching `CSSKeyframesRule` (by `animationName`) so a turning `@property` angle is seen.
- **Paint waivers** (`PF-MOTION-PROPS`): an element, or an ancestor, with
  `data-motion-accent="<id>"` may also animate the properties listed for that id, nothing more.
  A new id needs an accent card (`43-accents-recipes.md`) stating its cost.
  ```js
  const WAIVERS = {
    A1: ['--glow-angle'],                         // ring area; one pass, loops only on hover/focus
    A7: ['stroke-dashoffset'],                    // a 20px check, drawn once
    skeleton: ['background-position', 'background-position-x', 'background-position-y'], // while busy
    'edge-fade': ['--fade-top', '--fade-bottom'], // mask stops, scroll-driven
  };
  ```

## 7. Atelier detector (source checks tied to rule ids)
`npx design-skill detect src --format sarif -o atelier.sarif` reads HTML, CSS, JSX/TSX, Vue,
Svelte, Astro and server templates; no browser. 30 checks, each tied to `AD-`/`PF-` ids
(`--list-rules`); `detector/catalog.json` says which ids stay manual and why. Exit 0 clean,
2 on findings (`--fail-on error` to gate errors only). Upload the SARIF to code scanning.
Waive in a comment, with a reason, optionally dated:
`/* atelier-ignore AD-TYPE-DEFAULT-SANS until=2027-06-30 -- Inter is the brand face */`.
Waivers that suppress nothing are reported as stale (`--strict-waivers` fails on them).

## Recommended minimum gate (any serious project)

- [ ] `@axe-core/playwright` on key flows, gate serious+critical → zero
- [ ] Storybook addon-a11y `test: 'error'` on components
- [ ] LHCI `categories:accessibility ≥ 0.9`, CWV budget (CLS ≤0.1)
- [ ] Stylelint `color-no-hex` + `declaration-strict-value` (no raw values)
- [ ] `better-tailwindcss` for class hygiene
- [ ] Visual regression (Playwright/Chromatic/Argos) on core screens, deterministic config
- [ ] Motion: Stylelint tokens rule + reduced-motion and debug greps + runtime loop probe (§6)
- [ ] Atelier detector in CI, SARIF uploaded, no stale waivers (§7)
