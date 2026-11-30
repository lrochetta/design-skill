# 81 — Anti-defaults (the AI-slop tells)

The good part of the taste-skill genre: a named list of the specific patterns that mark UI as
machine-generated. This is a **blocklist**, scanned at pre-flight (`80`). Naming the tell beats
"be original" — you can check for a named thing.

## Layout / structure tells

- <!-- id: AD-LAYOUT-CENTERED-HERO --> **Centered hero at high VARIANCE.** The default centered stack reads as templated. Break to
  asymmetric unless VARIANCE is deliberately low (`30`).
- <!-- id: AD-LAYOUT-THREE-CARDS --> **Three equal feature cards.** The single most recognizable AI shape. Vary weight: hero
  feature + supporting, bento, alternating rows (`30`).
- <!-- id: AD-LAYOUT-NO-MEASURE --> **Everything full-width, no max-width.** Body text spanning 1600px; no readable measure (`12`).
- <!-- id: AD-LAYOUT-UNIFORM-PADDING --> **Uniform section padding used as "breathing".** Space should build hierarchy, not pad
  uniformly (`13`).
- <!-- id: AD-LAYOUT-EYEBROW-EVERYWHERE --> **Eyebrow micro-label on every section.** Max one per ~3 sections (`13`).
- <!-- id: AD-LAYOUT-SYMMETRY --> **Symmetric everything** — perfect 50/50 splits, dead-centered, no tension. Even calm designs
  have a focal point.

## Color tells

- <!-- id: AD-COLOR-RAW-PALETTE --> **Default Tailwind palette raw** (`bg-blue-500`, `text-gray-400`) instead of a considered
  OKLCH token set (`11`).
- <!-- id: AD-COLOR-GRADIENT-EVERYWHERE --> **Gradient-everywhere** (purple→pink hero gradients, gradient text, gradient buttons) as a
  substitute for a real palette. Avoid gradients unless the brief asks (v0). 
- <!-- id: AD-COLOR-DEFAULT-PURPLE --> **Purple/violet as the default brand hue.** The unconsidered "AI startup" color. Choose from
  the brief, not by default (v0).
- <!-- id: AD-COLOR-DEAD-GRAY --> **Dead-gray neutrals** with zero hue tint (`11`, `14`).
- <!-- id: AD-COLOR-NO-SYSTEM --> **>5 colors** with no system, or every semantic state a different random hue (`11`).
- <!-- id: AD-COLOR-HOUSE-PALETTE --> **The reused "premium" palette** (warm beige + brass + oxblood, or the same dark-glass look)
  applied to every project. Don't carry a house look across briefs — derive per brief
  (taste-as-retrieval, `00-decision-tree.md`).

## Typography tells

- <!-- id: AD-TYPE-DEFAULT-SANS --> **Inter (or Geist) by default**, unconsidered, on every project (`12`).
- <!-- id: AD-TYPE-PREMIUM-SERIF --> **Serif to look "premium"** on a non-editorial product (`12`).
- <!-- id: AD-TYPE-SIZE-ONLY --> **One weight, size-only hierarchy** — everything big (`12`).
- <!-- id: AD-TYPE-TOO-MANY-FAMILIES --> **Three+ font families** (`12`).

## Component / imagery tells

- <!-- id: AD-IMG-DIV-MOCKUP --> **Device or product mockups drawn with divs** — browser chrome, phones,
  dashboards rebuilt from boxes. They show a product that does not exist, break at other widths and
  fill the accessibility tree with noise. **Instead:** a real screenshot in a sized `<picture>`
  with `alt`, framed by one border or a single SVG frame at most (`16`, `30`).
- <!-- id: AD-IMG-BLOB-FILLER --> **Decorative blob SVGs / floating gradient orbs** as filler background (`30`).
- <!-- id: AD-IMG-STOCK-FILLER --> **Placeholder / atmospheric stock filler** images that say nothing.
- <!-- id: AD-COMP-GLASS-EVERYWHERE --> **Glassmorphism everywhere** as a substitute for hierarchy.
- <!-- id: AD-COMP-EMOJI-ICONS --> **Emoji as UI icons** in a serious product (use a real icon set: Lucide, etc.).
- <!-- id: AD-COMP-HEAVY-SHADOW --> **`shadow-2xl` on everything**, heavy borders, `rounded-3xl` maximalism (`14`).

## Motion and interaction tells

Each entry: what it is, why it fails, what to do instead. Craft details live in `40`, `42` and
`43`; the accessibility floor in `23`.

- <!-- id: AD-MOTION-REVEAL-EVERYTHING --> **Everything fades/slides in on scroll** — unjustified, uniform, often janky (`40`).
- <!-- id: AD-MOTION-AUTOPLAY-PARALLAX --> **Autoplay carousels**, parallax for its own sake, no reduced-motion path (`23`).

- <!-- id: AD-MOTION-SCROLL-HIJACK --> **Hijacked smooth scroll** — a script that intercepts the
  wheel and eases a transformed page instead of letting it scroll. It lags behind the input,
  ignores the OS scroll settings and breaks Space/Page Down, find-in-page, anchors, scroll
  restoration and zoom; motion-sensitive users lose control. **Instead:** native scroll;
  `scroll-behavior: smooth` for in-page jumps only, `auto` under reduced motion; scroll effects
  read native scroll (`animation-timeline`, `41`).
- <!-- id: AD-MOTION-TEXT-SPLIT --> **Text animated per character, or in a loop** — letters flying
  in, typewriter cycles, rotating or shimmering words. Split text can be read out letter by
  letter, breaks selection, search, translation and ligatures; looping text competes with reading
  and needs a pause after 5 s (WCAG 2.2.2). **Instead:** static text, or one reveal per line,
  played once, with the text in the HTML and visible without JS; if split, keep the whole string
  in a visually hidden copy and `aria-hidden` the pieces.
- <!-- id: AD-MOTION-CUSTOM-CURSOR --> **Custom or magnetic cursor** — a follower dot, or buttons
  that pull toward the pointer. It replaces the cursor people enlarge or recolor for low vision,
  trails a frame behind, does nothing on touch, and a target that moves is harder to hit.
  **Instead:** the system cursor with the right `cursor` keyword; feedback on the target itself,
  inside `@media (hover: hover) and (pointer: fine)`.
- <!-- id: AD-MOTION-BOUNCY-SPRING --> **Over-bouncy springs** — visible wobble on panels, menus
  or data. Overshoot makes product UI look unsure, delays the moment it settles, and oscillation
  is a vestibular trigger. **Instead:** bounce ≤ 0.15 on product UI, ≤ 0.25 on marketing, none
  on layout and numbers (`40`).
- <!-- id: AD-MOTION-STAGGER-EVERYWHERE --> **Stagger on everything** — every list, card grid and
  table row cascades in, again on each filter or page. It delays what the user came for.
  **Instead:** stagger only a small group on first appearance, whole sequence ≤ 300 ms (`40`);
  never on filter, sort, pagination or table rows.
- <!-- id: AD-MOTION-ROLLING-COUNTER --> **Rolling counters on operational data** — balances,
  stock, queues or live metrics that count up. Every frame shows a wrong number, people read it
  mid-roll, refreshes replay it. **Instead:** the final value at once, `tabular-nums`, change
  shown by a short highlight or a delta label ("+12 since 09:00"); a count-up only for a one-off
  marketing figure whose final value is in the HTML (`43`).
- <!-- id: AD-MOTION-MARQUEE-NO-PAUSE --> **Marquee without a pause** — an endless logo or text
  strip. Moving content over 5 s beside other content needs pause/stop (WCAG 2.2.2); its links
  slide away from keyboard focus; the duplicate is read twice. **Instead:** a static grid, or a
  marquee with a visible pause button that also stops on hover and focus, the duplicate
  `aria-hidden` and `inert`, static under reduced motion.
- <!-- id: AD-MOTION-CONFETTI --> **Confetti for routine actions** — a burst on save or login.
  Celebration loses meaning, distracts, and particles can flash (WCAG 2.3.1). **Instead:** a plain
  confirmation (`35`, `37`); keep a celebration for a rare milestone the user earned, once,
  short, none under reduced motion.
- <!-- id: AD-MOTION-3D-GADGET --> **Decorative 3D gadgets** — spinning globes, icon clouds,
  WebGL blobs. Heavy scripts and GPU work cost LCP, INP and battery, fail where WebGL is off, and
  carry no information. **Instead:** an image, diagram or video poster that says something; if 3D
  is the product (a configurator), load it on demand over a static fallback.
- <!-- id: AD-MOTION-ACCENT-STACK --> **Stacked accents** — glowing border plus shine plus
  spotlight plus parallax on one card or one screen. Nothing stands out when everything does, and
  the costs add up. **Instead:** the accent budget of `43`: 0/1/2 by `MOTION` dial (at most 1 scroll-coupled), at
  most one per viewport, none on dense product surfaces, forms, settings, tables, errors, billing/checkout payment, danger zones.
- <!-- id: AD-MOTION-FAKE-HSCROLL --> **Fake horizontal scroll** — a pinned section that turns the
  vertical wheel into a sideways track. The scrollbar lies, keyboard and screen-reader order no
  longer match, it breaks at zoom and reflow (WCAG 1.4.10) and traps people who want to skip.
  **Instead:** stacked sections; for a real carousel, an `overflow-x` scroller with
  `scroll-snap`, visible buttons and focusable items.
- <!-- id: AD-MOTION-DEBUG-MARKERS --> **Animation debug markers in production** — scroll
  markers, timeline scrubbers, devtools panels, outlines left on. Visible junk, leaked internals,
  extra bytes. **Instead:** load debug helpers only in development builds; checked by
  `PF-MOTION-DEBUG` (`80`).

## Content tells

- <!-- id: AD-COPY-GENERIC-ACTION --> **"Submit" / "OK" buttons** instead of named actions (`60`).
- <!-- id: AD-COPY-VAGUE-PROOF --> **"Trusted by thousands"** vague social proof; lorem-ipsum left in.
- <!-- id: AD-COPY-EM-DASH-NOTE --> **Em dashes used as an "AI tell" superstition** — note this is itself folklore in its
  totalizing form. The grounded rule is a copy-editing preference (prefer colon/comma where
  clearer), not a hard ban, and never touch em dashes in `alt` text or user content (`60`).

## How to use

At pre-flight, scan the built UI against this list. Any hit is a finding: either justify it
(low-VARIANCE brief genuinely wants a centered hero) or fix it. The goal is not novelty for its
own sake — it's the *absence of unconsidered defaults*. A considered centered hero is fine; a
defaulted one is the tell.

Every rule carries a stable id in an HTML comment (prefix `AD-`). Findings, waivers and tools cite the id,
never the wording; ids are never renumbered or reused, only retired.
