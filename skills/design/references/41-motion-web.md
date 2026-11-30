# 41 — Motion on the web (implementation)

Implements `40-motion-system.md` with 2026 web APIs and libraries, under the a11y constraints
of `23-motion-a11y.md`.

## Choose the tool

The engine decision table (CSS → WAAPI → Motion → GSAP, row by need) and the lifecycle rules
live in `42-motion-craft.md`. Short form: **CSS first**, WAAPI for scripted sequences, Motion
for velocity-carrying springs and gestures, GSAP for pinning, long timelines and its plugins.
Don't pull GSAP for a fade.

## 2026 web APIs (prefer native)

1. **View Transitions API** — animate between DOM states / pages with `document.startViewTransition()`
   (SPA) or the cross-document MPA form. Gives shared-element continuity cheaply. Provide a
   reduced-motion path and a no-support fallback (it degrades to an instant swap).
2. **CSS scroll-driven animations** (`animation-timeline: scroll()/view()`) — scroll-linked
   effects on the compositor, no JS scroll listeners. Far cheaper than JS parallax. Gate
   decorative uses behind reduced-motion.
3. **`@starting-style` + `transition-behavior: allow-discrete`** — animate elements entering
   from `display:none` and animate the top-layer (popover/dialog) enter/exit in pure CSS.
4. **Popover API + Anchor positioning** (`71-css-2026.md`) handle overlay show/hide with
   native transitions — less JS, correct top-layer behavior.

## Performance budget (motion is a perf concern)

1. **Animate only `transform`/`opacity`.** Anything triggering layout/paint per frame drops
   frames. Promote with `will-change` sparingly, remove after.
2. **60fps or don't ship it.** Test on a mid-range device, not your machine. Jank reads as
   broken, not premium.
3. **Lazy-load animation libraries** and heavy scroll setups; don't block first paint for a
   hero animation.
4. **Kill infinite background animation off-screen** (IntersectionObserver / `animation-play-state`)
   to save battery/CPU.
5. **Scroll-driven and parallax setups gate on** `matchMedia('(prefers-reduced-motion: no-preference)')`
   so they never initialize for reduced-motion users (`23`).

## Library notes

- **Motion** (the library once called Framer Motion; Motion One merged into it). Package
  `motion`: `import { animate } from "motion"` in plain JS, `motion/react` in React,
  `motion/mini` for a WAAPI-only `animate`. In React, render `m.*` components inside
  `<LazyMotion features={domAnimation} strict>` rather than `motion.*` (`domMax` only when drag
  or layout animation is needed): the feature bundle loads once and `strict` catches stray
  `motion.*`. `AnimatePresence` for exits. Springs take `{ type: "spring", visualDuration,
  bounce }`, the same two numbers as our tokens (`40`).
- **View Transitions before `layoutId`.** For shared-element continuity, first use
  `view-transition-name` + `document.startViewTransition()` (or `@view-transition { navigation:
  auto; }` across pages): native, no bundle, works in any stack. Reach for Motion's `layout` /
  `layoutId` only when the move must be interruptible mid-flight or VT cannot express it.
- **GSAP:** best for pinned scroll stories and long timelines (marketing). Cleanup through
  `gsap.context()` / `gsap.matchMedia()` + `revert()` (`42`). **Licence:** free for everyone,
  commercial use included, with all former paid plugins (SplitText, MorphSVG, ScrollSmoother…),
  under GSAP's own "Standard No Charge" licence, which is **not open source**. It forbids use in
  a tool that lets users build visual animations without code where that competes with
  Webflow's visual animation building. Websites and apps are fine; a no-code / visual builder
  product needs a check of the current text (gsap.com/standard-license) or written consent first.

## Delivery checklist

- [ ] CSS-first; library only where needed
- [ ] Native View Transitions / scroll-driven where they fit, with fallbacks
- [ ] transform/opacity only; 60fps on mid device
- [ ] Libraries + scroll setups lazy-loaded and reduced-motion-gated
- [ ] Off-screen loops paused
- [ ] React: `LazyMotion` + `m`; View Transitions tried before `layoutId`
- [ ] GSAP licence checked if the product is a visual / no-code builder
