# 80 — Pre-flight checklist (run before delivering any UI)

Non-negotiable. A piece of UI is not done until it passes this. It is mechanical — each item is
checkable, not a matter of taste. A failing pre-flight means the work is unfinished, regardless
of how it looks. Fail closed: if you can't verify an item, treat it as failing. Work that fails
only because it could not be verified may be handed over as a labelled draft, never as done.

## A. Foundations

- [ ] <!-- id: PF-COLOR-TOKENS --> Colors are OKLCH semantic tokens, no raw hex/rgb in components
      (`11`, `10`)
- [ ] Contrast: all text ≥4.5:1 (large ≥3:1), UI/graphics ≥3:1; checked with APCA/WCAG (`11`, `20`)
- [ ] <!-- id: PF-TYPE-DISCIPLINE --> ≤2 font families, not Inter-by-default; type from a fixed
      scale; body measure 45–75ch (`12`)
- [ ] <!-- id: PF-SPACE-SCALE --> Spacing on the 4px scale, no arbitrary px; `gap` not `space-*`;
      consistent rhythm (`13`)
- [ ] Radius from scale, nested corners concentric; ≤3 elevation levels, no heavy shadows (`14`)
- [ ] If a fresh `DESIGN.md` exists: values use its tokens, or new ones are added with a ledger row (`design-memory`)

## B. Accessibility (blockers — any fail blocks delivery)

- [ ] <!-- id: PF-A11Y-SEMANTIC --> Semantic HTML; non-native widgets use headless libs
      implementing APG (`21`)
- [ ] <!-- id: PF-A11Y-KEYBOARD --> Full keyboard operability, logical tab order, no traps; focus
      visible (outline, kept in forced colors) (`22`)
- [ ] <!-- id: PF-A11Y-NAMES --> Every input labelled; icon buttons named; errors tied via
      `aria-describedby` (`20`, `33`)
- [ ] Target size ≥24px (mobile ≥44px); info never by color alone (`20`)
- [ ] <!-- id: PF-A11Y-REFLOW --> Reflows at 320px, text to 200%, no h-scroll (`20`)
- [ ] `prefers-reduced-motion` respected; nothing flashes >3×/s (`23`)
- [ ] <!-- id: PF-A11Y-DOCUMENT --> One `<h1>`, headings nest, landmarks present, `<html lang>`
      set, images have alt (`20`)
- [ ] Focus not obscured by sticky UI; route changes move focus (`22`)

## C. States (the most-forgotten section)

- [ ] Empty (first-run) designed with a CTA (`35`)
- [ ] No-results (filter) distinct from empty (`35`)
- [ ] Loading = skeleton matching layout, not a collapsing spinner (`35`)
- [ ] Error states have a plain message + retry; input preserved (`35`, `33`)
- [ ] Success/confirmation shown; no layout shift between states (`35`)
- [ ] Main content shown on arrival; no "Load" button to reveal it (`35`)

## C3. Work items & obligations (if the UI lists alerts, tasks, deadlines or costs)

- [ ] One card per item; severity = rail + icon + word; actions are in-card buttons (`3D`)
- [ ] Obligations state what, period, amounts, renewal mode, dependants, consequence (`3D`)
- [ ] No field invented from free text; unknown values named with their reason (`3D`)

## C4. Redesign (if an existing screen was changed)

- [ ] Before/after content inventory present, every line ticked with its new place (`redesign`)

## C2. Assets (if the UI uses icons/images)

- [ ] <!-- id: PF-ICON-SET --> Single icon set, SVG (not icon font); decorative `aria-hidden`,
      icon-buttons `aria-label` (`15`)
- [ ] Images purposeful (no filler/blob art), sized (no CLS), correct `alt`, art-directed (`16`, `81`)

## D. Content

- [ ] <!-- id: PF-COPY-ACTION-LABELS --> Buttons name actions ("Create account", not "Submit");
      labels sentence case (`60`)
- [ ] Errors: cause + fix, no blame (`60`)
- [ ] <!-- id: PF-COPY-LINK-TEXT --> Plain language, consistent terms, link text describes
      destination (`60`)
- [ ] Strings externalized; layout survives ~40% expansion; logical props for RTL (`61`)

## E. Motion

- [ ] Every animation has a stated purpose; durations/easings tokenized (`40`)
- [ ] transform/opacity only; 60fps on a mid device; reduced-motion variant exists (`40`, `23`)
- [ ] Lowest engine that fits; created after mount, cancelled on teardown; springs/stagger from tokens (`42`, `40`)

Mechanical motion checks (how to run each one: `82` §6):

- [ ] <!-- id: PF-MOTION-LOOP --> ≤1 looping animation per viewport, an active progress indicator
      excepted; a loop longer than 5 s beside other content has a pause control (`23`)
- [ ] <!-- id: PF-MOTION-TOKENS --> Every transition/animation duration, delay and easing is a
      token (`var(--duration-*)`, `var(--ease-*)`); no literal ms/s or raw `cubic-bezier()` (`40`)
- [ ] <!-- id: PF-MOTION-PROPS --> Only `transform` (and `translate`/`scale`/`rotate`),
      `opacity`, `clip-path`, `filter` animate; no `transition: all`; any exception is named
      with a `data-motion-accent` waiver from `82` §6 (`40`)
- [ ] <!-- id: PF-MOTION-REDUCED --> Every stylesheet or script that animates has a
      `prefers-reduced-motion` block or gate; under `reduce` no decorative loop runs (`23`)
- [ ] <!-- id: PF-MOTION-DEBUG --> No animation debug markers, scrubbers or devtools in the
      shipped build (`81`)
- [ ] Accents within the accent budget of `43`: 0/1/2 by `MOTION` dial (at most 1 scroll-coupled),
      ≤1 per viewport, none on dense product surfaces, forms, settings, tables, errors, billing/checkout payment, danger zones; each from the catalogue (`43`)

## F. Anti-defaults (the AI-slop scan)

- [ ] Run `81-anti-defaults.md` — no tells present (centered-hero-at-high-variance, 3 equal
      cards, Inter default, gradient-everywhere, div-art, reused house palette, hijacked scroll,
      custom cursor, stacked accents, etc.); cite hits by their `AD-` id

## F2. Ethics & consent (if the UI has choices, pricing, or tracking)

- [ ] No dark pattern (opt-out as easy as opt-in; no confirmshaming; cancel ≤ signup depth) (`83`)
- [ ] <!-- id: PF-ETHICS-CONSENT --> Consent UI: "Reject all" equals "Accept all"; no pre-consent
      tracking; no pre-ticked boxes (`83`)
- [ ] Commerce: total incl. fees before payment; guest checkout; renewal terms explicit (`3B`)

## G. Implementation reality

- [ ] Real design-system package installed where named; not hand-recreated (`70`)
- [ ] One component system, composed not re-styled per-primitive (`70`)
- [ ] Native platform features (dialog/popover/anchor/view-transitions) with fallbacks (`71`)
- [ ] <!-- id: PF-IMPL-CLS --> Font-CLS handled; images sized; CWV within budget (`71`, `82`)
- [ ] Design→code parity: no untokenized values that have tokens; all interaction states present (`73`)

## H. Responsive

- [ ] Mobile-first; touch targets ≥44px; no hover-only affordances; inputs ≥16px (`38`)
- [ ] Safe areas respected; thumb-reachable primary actions (`38`)

## I. Visual check (`84`)

- [ ] Rendered in a browser and captured: 390×844 and 1440×900, light, dark, reduced motion (`84`)
- [ ] Still-frame test: the hero stands on its own with every animation off (`84`)
- [ ] Focus walk, 320 px reflow and 200 % text checks run with no flag left (`84`)
- [ ] No P0/P1 (`52` §5) left on the critique grid after at most 3 rounds
- [ ] No browser available: I **fails**. Report the pre-flight as failed on I and hand the work
      over only as a draft labelled "not visually verified" (`84`)

## Sign-off

Only when A–I pass. If gating in CI, wire `82-quality-gates.md` so B/E/G are enforced
automatically, not just self-attested.
