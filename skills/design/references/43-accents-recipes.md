# 43 — Accent recipes (cards A1–A8)

Load only for the accent you are building; budget and rules live in `43-accents.md`. Each card:
**Purpose** · **Where** · **Never** · **Recipe** (plain CSS, vanilla JS only when needed) ·
**Reduced** · **Cost** (*composite* = transform/opacity; *paint* = area repaints per frame) ·
**Pass when** · **Frameworks**. UI tokens (`--duration-*`, `--ease-*`, `--stagger*`) come from `40`;
the long accent durations are tokens too, defined once here, so no recipe holds a literal:
```css
:root {
  --accent-glow-turn: 3600ms;    /* A1: one pass, < 5 s */
  --accent-sheen-pass: 1100ms;   /* A2: the pass after load */
  --accent-sheen-delay: 800ms;   /* A2: waits for first paint to settle */
  --accent-sheen-replay: 900ms;  /* A2: hover / focus replay */
  --accent-count: 900ms;         /* A4: read by the script */
  --accent-marquee-loop: 32s;    /* A8: one full lap, pausable */
  --skeleton-sweep: 1400ms;      /* shimmer, only while [aria-busy="true"] (43, no-CLS) */
}
```
An accent that animates a paint property carries `data-motion-accent="<card>"` (waiver list in
`82` §6), so the runtime probe counts it as named, not as a slip.

### A1 — Glowing border (one card or one CTA)

- **Purpose:** marks the single recommended option among peers.
- **Where:** the recommended plan, or the one primary CTA of a marketing section.
- **Never:** on two elements of a page; on product surfaces; as the only cue (say "recommended").
- **Recipe:** a masked pseudo-element ring; a registered angle turns the gradient. Markup:
  `class="glow" data-motion-accent="A1"`.
  ```css
  @property --glow-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
  .glow { position: relative; isolation: isolate; }
  .glow::before { content: ""; position: absolute; inset: -1px; padding: 1.5px;
    border-radius: inherit; pointer-events: none;
    background: conic-gradient(from var(--glow-angle), transparent 0 60%, var(--accent) 80%, transparent 96%);
    mask-image: linear-gradient(#000 0 0), linear-gradient(#000 0 0);
    mask-clip: content-box, border-box; mask-composite: exclude; }
  @media (prefers-reduced-motion: no-preference) {
    .glow::before { animation: glow-turn var(--accent-glow-turn) linear 1; }  /* one pass */
    .glow:is(:hover, :focus-within)::before { animation-iteration-count: infinite; }
  }
  @keyframes glow-turn { to { --glow-angle: 360deg; } }
  ```
- **Reduced:** the ring is drawn, still (also without `@property` support).
- **Cost:** paint (the ring area) while turning; idle after the pass.
- **Pass when:** one ring per page; auto pass < 5 s; contrast passes with the ring removed.
- **Frameworks:** CSS only; set the class from data.

### A2 — CTA sheen

- **Purpose:** one pass of light points at the primary action.
- **Where:** the hero or closing CTA; light button, dark text.
- **Never:** secondary, destructive or disabled buttons; looping; twice per page.
- **Recipe:**
  ```css
  .sheen { position: relative; overflow: hidden; isolation: isolate; }
  .sheen::after { content: ""; position: absolute; inset-block: 0; inset-inline-start: 0;
    inline-size: 45%; pointer-events: none; transform: translateX(-130%) skewX(-18deg);
    background: linear-gradient(100deg, transparent, oklch(1 0 0 / .45), transparent); }
  @media (prefers-reduced-motion: no-preference) {
    .sheen::after { animation: sheen-pass var(--accent-sheen-pass) var(--ease-in-out)
      var(--accent-sheen-delay) 1; }
    .sheen:is(:hover, :focus-visible)::after {
      animation: sheen-pass var(--accent-sheen-replay) var(--ease-in-out) 1; }
  }
  @keyframes sheen-pass { to { transform: translateX(260%) skewX(-18deg); } }
  ```
- **Reduced:** no band. **Cost:** composite.
- **Pass when:** plays once (and on hover/focus); text contrast holds at the brightest frame.
- **Frameworks:** CSS only.

### A3 — Pointer spotlight (fine pointers only)

- **Purpose:** a soft light under the mouse makes a card grid feel responsive.
- **Where:** marketing card grids.
- **Never:** on touch; on dense data; where it lowers text contrast.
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
- **Reduced:** no tracking; the light sits centred.
- **Cost:** paint of the hovered card, at most once per frame.
- **Pass when:** no effect on touch; focus gets an equal highlight; contrast passes under the spot.
- **Frameworks:** one listener on the grid root; remove it and cancel the frame on unmount.

### A4 — KPI counter (final value in the HTML)

- **Purpose:** a marketing figure counts up once as it scrolls in.
- **Where:** a marketing stats band below the fold.
- **Never:** live data, money, operational dashboards, figures people act on; a figure visible
  at first paint (it would flash final, then zero).
- **Recipe:** HTML holds the final value (`<span data-count="12840">12,840</span>`). Script: skip
  under reduced motion or if on screen at load; on first intersection lock the width
  (`minInlineSize` = current width), set `aria-hidden` and add a visually hidden copy of the final
  text; count for `--accent-count` (read with `getComputedStyle`) ease-out with `Intl.NumberFormat(lang)`; on the last frame restore the
  string and remove both. Style: `font-variant-numeric: tabular-nums`.
- **Reduced / no JS:** the final value, still. **Cost:** text paint for < 1 s.
- **Pass when:** final value in the HTML and the only one read aloud; zero shift; plays once.
- **Frameworks:** render the final value server-side; the count is client-only.

### A5 — Line-by-line headline reveal

- **Purpose:** a section heading arrives line by line, in reading order.
- **Where:** one below-the-fold section heading.
- **Never:** the LCP element (usually the hero `h1`); per-character or looping text; body copy.
- **Recipe:** after `document.fonts.ready`, for an off-screen heading: split words into spans,
  group by `offsetTop` into lines, render `<span class="line"><span class="in" style="--i:N">`
  per line in an `aria-hidden` wrapper beside a visually hidden full copy. On intersection add
  `.is-revealed`; on the `transitionend` of the last line whose `propertyName` is `transform`,
  restore the plain text (wrapping, find, translation).
  ```css
  .line { display: block; overflow: clip; overflow-clip-margin: .2em; }
  .in { display: inline-block; vertical-align: top; opacity: 0; transform: translateY(.55em);
    transition: transform var(--duration-slow) var(--ease-out), opacity var(--duration-base) var(--ease-out);
    --delay: min(var(--i) * var(--stagger), var(--stagger-cap)); transition-delay: var(--delay); }
  .is-revealed .in { opacity: 1; transform: none; }
  ```
- **Reduced / no JS:** the heading is plain text from the start. **Cost:** composite.
- **Pass when:** LCP unchanged; text in the HTML, read once; plain text after the reveal.
- **Frameworks:** split on mount, restore before unmount; never in server templates (no line info).

### A6 — Shared-element continuity (View Transitions)

- **Purpose:** what you picked visibly becomes what you open.
- **Where:** gallery or list → detail, card → expanded card (marketing, catalogues).
- **Never:** on every navigation; with more than two named elements; where speed beats story.
- **Recipe:** name the clicked thumbnail just before the swap, move the name to the large version
  inside the update, clear it when `finished` settles.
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
    ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: var(--duration-fade); }
  }
  ```
  Multi-page: `@view-transition { navigation: auto; }` on both pages.
- **Reduced:** no named element, a `--duration-fade` cross-fade only. **Cost:** composite (snapshots).
- **Pass when:** focus moves to the new heading and back to the trigger; no name left after the
  swap; instant swap without the API.
- **Frameworks:** flush the update inside the callback (React `flushSync`; Vue `await nextTick()`,
  Svelte `await tick()` in an async callback).

### A7 — Drawn check / icon swap without layout shift

- **Purpose:** confirms a quick action where the user is looking.
- **Where:** copy, inline save, "added" states; allowed on product surfaces (feedback, off-budget).
- **Never:** unannounced; with a label change that resizes the button.
- **Recipe:** both icons and both labels share one grid cell, so the button keeps its size; the
  check draws with `pathLength="1"`; the button carries `data-motion-accent="A7"`.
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
  JS sets `data-state="done"`, announces in a `role="status"` region, resets after ~2s; on
  failure it says so.
- **Reduced:** the check appears already drawn. **Cost:** paint of a 20px icon.
- **Pass when:** same button width before/after; result announced; failure visible.
- **Frameworks:** render `data-state` from your store; CSS does the rest.

### A8 — Accessible logo marquee with pause

- **Purpose:** many customer logos in one calm, moving row.
- **Where:** a marketing logo band.
- **Never:** for content people must read; two per page; without a pause control.
- **Recipe:** HTML holds one list. Script (not under reduced motion) clones it as
  `aria-hidden="true"` + `inert`, adds `.is-moving`, shows the pause button.
  ```css
  .marquee-track { display: flex; inline-size: max-content; }
  .is-moving { overflow: hidden; mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent); }
  .is-moving .marquee-track { animation: marquee-run var(--accent-marquee-loop) linear infinite; }
  .is-moving:is(:hover, :focus-within) .marquee-track,
  .is-paused .marquee-track { animation-play-state: paused; }
  @keyframes marquee-run { to { transform: translateX(-50%); } }   /* RTL: +50% */
  ```
  Pause: a visible `<button aria-pressed="false">` with a fixed label next to the band; also
  pause off screen (IntersectionObserver).
- **Reduced / no JS:** one static wrapped list, no button. **Cost:** composite.
- **Pass when:** one copy in the a11y tree; clone not focusable; pause works by keyboard.
- **Frameworks:** a clone rendered in markup must carry `aria-hidden` and `inert`.

## Framework notes (all cards)

React: setup in `useEffect`, return the cleanup (observers, `requestAnimationFrame`, timers), use
refs. Vue: `onMounted`/`onBeforeUnmount`. Svelte: an action returning `destroy`. Server templates
(PHP, Django, Rails, Go): the CSS plus one `defer` script, `data-*` as the API. htmx/Turbo:
delegate on a stable parent, re-init on `htmx:afterSettle`/`turbo:load`, skip `data-ready` nodes.
