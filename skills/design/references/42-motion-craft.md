# 42 — Motion craft (pick the engine, own its lifecycle)

`40` decides what moves and how fast, `41` lists the web platform APIs, `23` sets the
accessibility floor. This module decides **which engine runs each motion** and how that motion
is born, interrupted and cleaned up, in any stack. Plain HTML + CSS first; climb a row only when
the row above cannot express the need.

## 1. Pick the engine (first row that fits wins)

| Need | Engine |
|---|---|
| Hover, focus, toggle, press feedback | CSS transition |
| Popover / dialog / toast enter and exit | CSS `@starting-style` + `transition-behavior: allow-discrete` |
| Spring feel on a discrete state change | CSS `linear()` spring token (`40`) |
| Short sequence or a value known only in JS (≤3 steps) | WAAPI `el.animate()` |
| Motion that keeps the pointer's velocity (drag, fling, retargeted spring) | Motion (`animate` in plain JS, `motion/react` in React, `41`) |
| Continuity between two states or two pages | View Transitions (same- and cross-document); WAAPI FLIP as fallback |
| Reveal once when scrolled into view | IntersectionObserver + class, or `animation-timeline: view()` |
| Progress bound to scroll position | `animation-timeline: scroll()` / `view()` |
| Pin, snap or a multi-stage scroll story | GSAP ScrollTrigger (licence: `41`) |
| Sequence of >3 steps with labels, seeking, scrubbing | GSAP timeline |
| SVG line that draws itself | `stroke-dashoffset` on a path with `pathLength="1"` |
| Morph between unlike shapes; text split into lines that must re-split on resize | GSAP plugins (MorphSVG, SplitText) |

- Server-rendered pages (PHP, Python, Ruby, Go templates, htmx): stay on the CSS and WAAPI rows;
  load a library as a module only on the pages whose row names it.
- **One engine per property per element.** Two engines writing `transform` on one node fight.

## 2. Lifecycle: create after mount, cancel on teardown, scope to a root

1. **Create only when the element exists and is connected** — never at import time, never on a
   selector that may match nothing yet.
2. **Keep the handle and release it on teardown:** WAAPI `animation.cancel()`, observers
   `disconnect()`, Motion controls `.stop()`, GSAP `ctx.revert()` from `gsap.context()` or
   `gsap.matchMedia()`, listeners via one `AbortController`.
3. **Scope every query to the component root** (`root.querySelectorAll`, `gsap.context(fn, root)`):
   two copies of a component must never animate each other.
4. **Gate at creation** on `matchMedia('(prefers-reduced-motion: no-preference)')` and react to
   its `change` event; the reduced variant is written first (`23`).

| Stack | Create in | Tear down in |
|---|---|---|
| Plain HTML / server templates | a custom element's `connectedCallback` (or `DOMContentLoaded` for a page) | `disconnectedCallback` / `pagehide` |
| htmx | `htmx.onLoad(el => …)`, scoped to `el` (runs for every swapped-in fragment) | `htmx:beforeCleanupElement` |
| React | `useEffect` (`useLayoutEffect` to measure then animate) on a `ref` | the effect's cleanup; StrictMode runs it twice in dev, so it must be idempotent |
| Vue | `onMounted` with a template ref | `onBeforeUnmount` |
| Svelte | an action (`use:fn`) or `$effect` / `onMount` | the action's `destroy` or the returned cleanup |

## 3. Interruption: always start from the current state

- A new target mid-flight starts **where the element is now**, never from where the previous
  animation began. CSS transitions do this natively, and a reversed transition runs shorter.
- `@keyframes` and WAAPI keyframes with an explicit start **jump**: read the live value first
  (`animation.commitStyles()` then `cancel()`), or let Motion/GSAP retarget.
- Anything a user can toggle quickly is a transition, not a keyframe animation.
- Never queue: a second input replaces the running animation. Never disable a control for the
  length of its animation.

## 4. Scroll: triggered vs coupled

| | Triggered (plays once) | Coupled (scrub) |
|---|---|---|
| Progress comes from | entering the viewport | the scroll position itself |
| Engine | IntersectionObserver, or `view()` + `animation-range` | `scroll()` / `view()` timelines; GSAP only to pin or snap |
| Fits | content reveals, sparingly (`81`) | marketing storytelling at MOTION ≥7 |
| Reduced motion | content shown at once, no reveal | static end state, no pinning |

- Content is visible without JavaScript: the hidden start state applies only under a class that
  the script adds, or inside `@supports (animation-timeline: view())`.
- The LCP element never waits for a reveal. Scroll speed, wheel and touch stay native (`23`).
- A pinned section can be scrolled past at normal speed and never traps keyboard focus.

## Delivery checklist

- [ ] Each motion uses the lowest engine row that fits; one engine per property per element
- [ ] Created after mount, scoped to its root, cancelled/reverted on teardown
- [ ] Interruptions start from the current state; nothing queues or locks a control
- [ ] Scroll effects classed triggered or coupled; content and LCP visible without JS
