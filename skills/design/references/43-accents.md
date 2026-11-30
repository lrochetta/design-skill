# 43 — Accents (budget + vetted catalogue)

An **accent** is decorative motion or light whose only job is to pull the eye to one thing or to
mark a moment. It is not feedback: a hover tint, a press, a focus ring or a state change is
interaction feedback (≤200ms, `40`) and sits **outside** this budget. Floor: `23-motion-a11y.md`.
Tokens: `40-motion-system.md`. Tool choice: `41-motion-web.md`.

## The budget (enforceable)

| `MOTION` dial | Accents allowed per page |
|---|---|
| 1–3 | **0** |
| 4–6 | **1** |
| 7–10 | **2**, of which at most **1** is scroll-coupled |

1. **Never more than one accent per viewport height.** Two in the same screen compete and both lose.
2. **Zero accents** on dense product surfaces (operational dashboards, tables, lists of records),
   forms, settings, error states, billing, checkout payment steps, danger zones. Calm wins there.
3. **Only from this catalogue.** A new accent needs a full card (fields below) and a demo captured
   in normal and reduced motion before it is used.
4. **Automatic play ends within 5 s** or gets a visible pause control (WCAG 2.2.2). Loops run only
   while the user hovers or focuses, or have a pause button (A8).
5. **Reduced-motion variant is written first**, then the motion. Under `reduce` the accent is
   replaced (still state, or a fade ≤150ms), never just broken.
6. **Accents never carry meaning.** Contrast passes at rest without them; removing every accent
   loses no information.
7. **No CLS, LCP untouched.** An accent never changes layout and never hides the LCP element.

**Cost labels** used below: *composite* = only `transform`/`opacity` change, GPU, cheapest;
*paint* = an area repaints each frame (CPU), keep it small and short; *layout* = forbidden.

## Card format

Each card gives: **Purpose** (one sentence) · **Where** · **Never** · **Recipe** (plain HTML/CSS,
vanilla JS only when CSS cannot) · **Reduced** · **Cost** · **Pass when** · **Frameworks**.
Tokens (`--duration-*`, `--ease-*`) come from `40`.

### A1 — Glowing border (one card or one CTA)

- **Purpose:** marks the single recommended option among peers.
- **Where:** the recommended plan, or the one primary CTA of a marketing section.
- **Never:** on two elements of a page; on every card; on product surfaces; as the only cue
  (the card also says "recommended" in text).
- **Recipe:** a ring drawn by a masked pseudo-element; a registered angle makes the gradient turn.
  ```css
  @property --glow-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
  .glow { position: relative; isolation: isolate; }
  .glow::before { content: ""; position: absolute; inset: -1px; padding: 1.5px;
    border-radius: inherit; pointer-events: none;
    background: conic-gradient(from var(--glow-angle), transparent 0 60%, var(--accent) 80%, transparent 96%);
    mask-image: linear-gradient(#000 0 0), linear-gradient(#000 0 0);
    mask-clip: content-box, border-box; mask-composite: exclude; }
  @media (prefers-reduced-motion: no-preference) {
    .glow::before { animation: glow-turn 3.6s linear 1; }            /* one pass, < 5 s */
    .glow:is(:hover, :focus-within)::before { animation-iteration-count: infinite; }
  }
  @keyframes glow-turn { to { --glow-angle: 360deg; } }
  ```
- **Reduced:** the ring is drawn, it does not turn. Without `@property` support it is static too.
- **Cost:** paint (the ring area) while turning; idle after the pass.
- **Pass when:** one ring per page; auto pass < 5 s; card text and border contrast pass with the
  ring removed.
- **Frameworks:** CSS only; set the class on the recommended item from data, not by hand.

### A2 — CTA sheen

- **Purpose:** a single pass of light that points at the primary action.
- **Where:** the main CTA of a hero or closing section; light button, dark text.
- **Never:** on secondary, destructive or disabled buttons; looping; more than one per page.
- **Recipe:**
  ```css
  .sheen { position: relative; overflow: hidden; isolation: isolate; }
  .sheen::after { content: ""; position: absolute; inset-block: 0; inset-inline-start: 0;
    inline-size: 45%; pointer-events: none; transform: translateX(-130%) skewX(-18deg);
    background: linear-gradient(100deg, transparent, oklch(1 0 0 / .45), transparent); }
  @media (prefers-reduced-motion: no-preference) {
    .sheen::after { animation: sheen-pass 1.1s var(--ease-in-out) .8s 1; }
    .sheen:is(:hover, :focus-visible)::after { animation: sheen-pass .9s var(--ease-in-out) 1; }
  }
  @keyframes sheen-pass { to { transform: translateX(260%) skewX(-18deg); } }
  ```
- **Reduced:** no band. **Cost:** composite.
- **Pass when:** plays once (and on hover/focus); text contrast holds at the band's brightest
  frame (dark text on a light button only gains contrast).
- **Frameworks:** CSS only.

### A3 — Pointer spotlight (fine pointers only)

- **Purpose:** a soft light under the mouse makes a grid of cards feel responsive.
- **Where:** marketing feature grids, galleries.
- **Never:** on touch (no hover); on dense data; on text-heavy cards where it lowers contrast.
- **Recipe:** one delegated listener, one style write per frame.
  ```css
  .spot { --x: 50%; --y: 50%; position: relative; isolation: isolate; }
  .spot::before { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit;
    pointer-events: none; opacity: 0; transition: opacity var(--duration-base) var(--ease-out);
    background: radial-gradient(18rem circle at var(--x) var(--y), oklch(from var(--accent) l c h / .14), transparent 70%); }
  @media (hover: hover) and (pointer: fine) { .spot:hover::before { opacity: 1; } }
  .spot:focus-within::before { opacity: 1; }                 /* keyboard parity */
  ```
  ```js
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let last, frame = 0;
  grid.addEventListener('pointermove', (e) => {
    if (!fine.matches || still.matches || e.pointerType === 'touch') return;
    last = e; if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0;
      const card = last.target.closest('.spot'); if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--x', last.clientX - r.left + 'px');
      card.style.setProperty('--y', last.clientY - r.top + 'px'); });
  });
  ```
- **Reduced:** the light does not track; it sits centred on hover/focus.
- **Cost:** paint of the hovered card, at most once per frame.
- **Pass when:** no effect on touch; keyboard focus gets an equal highlight; text contrast passes
  under the brightest spot.
- **Frameworks:** attach to the grid root once; remove the listener and cancel the frame on unmount.

### A4 — KPI counter (final value in the HTML)

- **Purpose:** a figure counts up once as it scrolls in, to give a marketing number a moment.
- **Where:** a marketing stats band below the fold.
- **Never:** live or refreshed data, money owed or charged, operational dashboards, any figure
  someone acts on; a figure visible at first paint (it would flash final, then zero).
- **Recipe:** the HTML holds the final value (`<span data-count="12840">12,840</span>`). Script:
  skip under reduced motion or if the element is on screen at load; on first intersection lock the
  width (`el.style.minInlineSize = width + 'px'`), set `aria-hidden` on the number and add a
  visually hidden sibling with the final text; count over ~900ms on an ease-out curve with
  `Intl.NumberFormat(lang)`; on the last frame restore the original string, drop `aria-hidden`
  and the sibling. Number style: `font-variant-numeric: tabular-nums`.
- **Reduced / no JS:** the final value, still. **Cost:** text paint for < 1 s.
- **Pass when:** HTML source shows the final value; screen readers only ever get the final value;
  zero layout shift; plays once.
- **Frameworks:** render the final value on the server (SSR); the count is a client-only enhancement.

### A5 — Line-by-line headline reveal

- **Purpose:** a section heading arrives line by line, in reading order.
- **Where:** one below-the-fold section heading.
- **Never:** the LCP element (usually the hero `h1`): it is never hidden, faded or clipped;
  per-character or looping text; body copy.
- **Recipe:** after `document.fonts.ready`, for a heading that is off screen: split words into
  spans, group them by `offsetTop` into lines, render each line as
  `<span class="line"><span class="in" style="--i:N">…</span></span>` inside an `aria-hidden`
  wrapper next to a visually hidden copy of the full text. On intersection add `.is-revealed`;
  when the last line's `transitionend` fires, put the plain text back (wrapping, find-in-page and
  translation keep working).
  ```css
  .line { display: block; overflow: clip; overflow-clip-margin: .2em; }
  .in { display: inline-block; vertical-align: top; opacity: 0; transform: translateY(.55em);
    transition: transform var(--duration-slow) var(--ease-out), opacity var(--duration-base) var(--ease-out);
    transition-delay: calc(var(--i) * 70ms); }               /* total stagger ≤ 300ms */
  .is-revealed .in { opacity: 1; transform: none; }
  ```
- **Reduced / no JS:** the heading is plain text from the start. **Cost:** composite.
- **Pass when:** LCP element and time unchanged; text present in the HTML; read once by screen
  readers; the heading is plain text after the reveal.
- **Frameworks:** split in the mount hook and restore before unmount; never split in server
  templates (the server cannot know where lines break).

### A6 — Shared-element continuity (View Transitions)

- **Purpose:** the thing you picked visibly becomes the thing you open.
- **Where:** gallery → detail, list → detail, card → expanded card (marketing, catalogues).
- **Never:** on every navigation; with more than one or two named elements; on product screens
  where speed matters more than story.
- **Recipe:** give the clicked thumbnail a `view-transition-name` just before the swap, move the
  name to the large version inside the update, clear it when `finished` settles.
  ```js
  function swap(update, from, to) {
    if (!document.startViewTransition) return update();      // instant swap fallback
    const named = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (named) from.style.viewTransitionName = 'picked';
    const t = document.startViewTransition(() => {
      if (named) from.style.viewTransitionName = '';
      update();                                              // also moves focus to the new heading
      if (named) to.style.viewTransitionName = 'picked';
    });
    t.finished.finally(() => { to.style.viewTransitionName = ''; });
  }
  ```
  ```css
  ::view-transition-group(*) { animation-duration: var(--duration-slow); animation-timing-function: var(--ease-out); }
  @media (prefers-reduced-motion: reduce) {
    ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 120ms; }
  }
  ```
  Multi-page sites: `@view-transition { navigation: auto; }` on both pages, same names.
- **Reduced:** no named element, a 120ms cross-fade only. **Cost:** composite (snapshots).
- **Pass when:** focus lands on the new view's heading and returns to the trigger on back;
  no name left on any element after the swap; works (instantly) without the API.
- **Frameworks:** run the update inside the callback and flush it synchronously (React
  `flushSync`; Vue `await nextTick()` or Svelte `await tick()` inside an async callback).

### A7 — Drawn check / icon swap without layout shift

- **Purpose:** confirms a quick action (copy, save, add) where the user is looking.
- **Where:** copy buttons, inline save, "added" states. Allowed on product surfaces too: it is
  feedback, so it sits outside the budget.
- **Never:** as the only confirmation (announce it too); with a label change that resizes the button.
- **Recipe:** both icons and both labels share one grid cell, so the button keeps its size; the
  check draws with `pathLength="1"`.
  ```css
  .icon, .label { display: inline-grid; } .icon > *, .label > * { grid-area: 1 / 1; }
  .check { opacity: 0; } .check path { stroke-dasharray: 1; stroke-dashoffset: 1; }
  .done-label { visibility: hidden; }
  [data-state="done"] .copy-icon { opacity: 0; transform: scale(.6); }
  [data-state="done"] .check { opacity: 1; }
  [data-state="done"] .check path { stroke-dashoffset: 0;
    transition: stroke-dashoffset var(--duration-base) var(--ease-out); }
  [data-state="done"] .idle-label { visibility: hidden; }
  [data-state="done"] .done-label { visibility: visible; }
  ```
  JS sets `data-state="done"`, writes "Copied to the clipboard" in a `role="status"` region and
  resets after ~2s; on failure it says so and keeps the idle state.
- **Reduced:** the check appears already drawn. **Cost:** paint of a 20px icon.
- **Pass when:** button width identical before and after; result announced; failure path visible.
- **Frameworks:** keep the state in your store and render `data-state`; the CSS does the rest.

### A8 — Accessible logo marquee with pause

- **Purpose:** shows many customer logos in one calm, moving row.
- **Where:** a marketing logo band.
- **Never:** for content people must read (quotes, prices, news); two marquees on a page; without
  a pause control.
- **Recipe:** the HTML holds one list. Script (skipped under reduced motion) clones it, marks the
  clone `aria-hidden="true"` and `inert`, adds `.is-moving` and shows the pause button.
  ```css
  .marquee-track { display: flex; inline-size: max-content; }
  .is-moving { overflow: hidden; mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent); }
  .is-moving .marquee-track { animation: marquee-run 32s linear infinite; }
  .is-moving:is(:hover, :focus-within) .marquee-track,
  .is-paused .marquee-track { animation-play-state: paused; }
  @keyframes marquee-run { to { transform: translateX(-50%); } }   /* RTL: +50% */
  ```
  Pause: a real, visible `<button aria-pressed="false">` with a fixed label ("Pause logo scroll")
  next to the band. Also pause when off screen (IntersectionObserver).
- **Reduced / no JS:** one static, wrapped list; no clone, no button. **Cost:** composite.
- **Pass when:** one copy in the accessibility tree; clone not focusable; pause works by keyboard
  and holds; static under reduced motion.
- **Frameworks:** if you render the clone in markup, it must carry `aria-hidden` and `inert`; the
  script version is safer.

## Framework notes (all cards)

- **React:** run setup in `useEffect` and return the cleanup (disconnect observers, cancel
  `requestAnimationFrame`, clear timers); use refs, not global selectors.
- **Vue:** `onMounted` / `onBeforeUnmount`. **Svelte:** an action (`use:accent`) returning `destroy`.
- **Server templates (PHP, Django/Jinja, Rails, Go):** ship the CSS plus one `defer` script;
  `data-*` attributes are the API.
- **htmx / Turbo:** delegate listeners on a stable parent, re-run init on `htmx:afterSettle` /
  `turbo:load`, and skip nodes already initialised (`data-ready`).

## No-CLS micro-techniques (feedback, outside the budget)

- **Sliding highlight:** one indicator behind the tabs moves to the active item (`clip-path: inset()`
  or `transform` from its `offsetLeft`/`offsetWidth`); the items never change size.
- **Weight without reflow:** reserve the bold width with a hidden twin:
  `a { display: inline-grid } a::after { content: attr(data-label); font-weight: 750; visibility: hidden; block-size: 0; overflow: hidden }`.
- **Skeleton in the same cell:** skeleton and value stacked in one grid cell (`grid-area: 1 / 1`),
  sized by the value; swap visibility, never insert.
- **Edges fade on scroll:** a mask driven by `animation-timeline: scroll(self)` on two registered
  lengths; no fade where unsupported.
- **Shimmer only while loading:** a skeleton sweep exists only in an "in progress" state, stops
  when data lands, and is still under reduced motion.
- **Reserve async slots:** badges, counters and toasts get their space (`min-inline-size`,
  `tabular-nums`, overlay positioning) before content arrives.
- **Press, not resize:** feedback uses `transform: scale(.98)` or `box-shadow`, never padding,
  border-width or font-size changes.

## Delivery checklist

- [ ] Accent count fits the `MOTION` dial; ≤1 per viewport; none on excluded surfaces
- [ ] Each accent is a catalogue card (or has a new card plus a captured demo)
- [ ] Reduced-motion variant present and checked; auto play ends < 5 s or can be paused
- [ ] Contrast passes at rest and at the accent's brightest frame
- [ ] Zero CLS from accents; LCP element never hidden; content works without JS
