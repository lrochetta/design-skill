# 40 — Motion system (tokens, timing, choreography)

Motion is a system with tokens, not per-element magic numbers. See `23-motion-a11y.md` for
the accessibility floor (which is mandatory) and `41-motion-web.md` for web implementation.

## Why agents fail here by default

Random durations, ease-linear everything, animating everything at once, and motion with no
purpose. Motion that doesn't communicate is noise.

## Rules (enforceable)

1. **Every animation justifies itself in one sentence**: it conveys *hierarchy*, *feedback*,
   *state transition*, or *spatial continuity*. If you can't state which, remove it.
2. **Duration tokens, not literals.** Define a scale and use it:
   - instant ~100ms (micro feedback, hover)
   - fast ~150–200ms (buttons, toggles, small moves) — **interaction feedback ≤200ms**
   - base ~250–300ms (most UI transitions, enters/exits)
   - slow ~400–500ms (large surfaces, page-level)
   Anything >~500ms for UI feels broken, and that ceiling applies to a spring's `-duration` token
   (its full time to rest) too. (Rauno: ≤200ms for interactions; Emil: sub-300ms.)
3. **Easing tokens by intent:**
   - `ease-out` for elements *entering* (decelerate into place) — the most common.
   - `ease-in` for elements *leaving* (accelerate away).
   - `ease-in-out` for moves between two on-screen states.
   - Never `linear` except for continuous loops (spinners, progress).
4. **Springs are tokens defined by two numbers: visual duration + bounce.** Visual duration =
   when the motion looks finished; bounce 0 = no overshoot. Export each spring as a CSS
   `linear()` curve of 16–20 points spanning the time to rest (about 1.3–1.55× the visual
   duration, less as bounce grows; that is the `-duration` token, ≤500ms), with a
   `cubic-bezier()` fallback outside `@supports`.
   **Bounce ≤0.15 on product surfaces, ≤0.25 on marketing**; no bounce on exits, errors or
   destructive actions. Motion that must keep the finger's velocity (drag, fling) needs a JS
   spring with the same two numbers (`42`).
5. **Exits are shorter than entries** (about ⅔ of the entry), use `ease-in` and never bounce:
   the user has moved on.
6. **Choreograph, don't detonate.** Stagger with one token, `--stagger: 30ms`, and cap the whole
   spread with `--stagger-cap: 300ms`: `--delay: min(var(--i) * var(--stagger), var(--stagger-cap));
   transition-delay: var(--delay);` with `--i` set per item (the custom property keeps the
   declaration a plain `var()` for the token lint, `82` §6). Later items share the last slot;
   never stagger a long list item by item.
7. **Animate cheap properties:** `transform` and `opacity` (compositor-friendly). Avoid
   animating layout properties (width/height/top/left) — they jank.
8. **Motion reinforces spatial model:** things that are related move together; a panel slides
   from the edge it lives on; a modal scales from where it was triggered when feasible.
9. **Respect reduced-motion** at the system level (`23`): every motion token has a reduced
   variant that swaps movement for a short fade (`--duration-fade`, ≤150ms), not for nothing.

## Motion tokens (reference shape)

```
--duration-instant: 100ms;  --duration-fast: 180ms;  --duration-base: 280ms;  --duration-slow: 450ms;
--duration-fade: 120ms;    /* the reduced-motion replacement fade, ≤150ms */
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);
--ease-in:  cubic-bezier(0.7, 0, 0.84, 0);
--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
--stagger: 30ms;  --stagger-cap: 300ms;   /* total spread */
```

Spring tokens (output of `tools/spring-linear.mjs` in the design-skill repo; regenerate on a
server, never edit the numbers by hand). Accent-only tokens (long one-pass and loop durations)
live at the top of `43-accents-recipes.md`, never in UI transitions. Pair each curve with its
`-duration`:

```css
:root {
  --spring-press-duration: 230ms; /* looks done at 150ms, bounce 0 (product) */
  --spring-press: cubic-bezier(0.33, 0.765, 0.125, 1);
  --spring-ui-duration: 340ms; /* looks done at 250ms, bounce 0.1 (product) */
  --spring-ui: cubic-bezier(0.285, 0.47, 0.09, 1.105);
  --spring-pop-duration: 490ms; /* looks done at 380ms, bounce 0.25 (marketing) */
  --spring-pop: cubic-bezier(0.38, 0.805, 0.105, 1.13);
}
@supports (transition-timing-function: linear(0, 1)) {
  :root {
    --spring-press: linear(0, 0.1111, 0.3132, 0.5068, 0.6614, 0.7746, 0.8532, 0.906, 0.9406, 0.9628, 0.9769, 0.9858, 0.9913, 0.9947, 0.9968, 0.9981, 0.9988, 1);
    --spring-ui: linear(0, 0.0936, 0.2791, 0.4715, 0.6355, 0.7611, 0.8509, 0.9115, 0.9504, 0.9742, 0.9881, 0.9956, 0.9994, 1.001, 1.0015, 1.0015, 1.0012, 1);
    --spring-pop: linear(0, 0.0891, 0.2778, 0.4851, 0.6685, 0.8111, 0.9109, 0.9739, 1.0089, 1.0246, 1.0284, 1.0257, 1.0203, 1.0144, 1.0092, 1.0052, 1.0025, 1);
  }
}
```

## Delivery checklist

- [ ] Each animation has a stated purpose
- [ ] Durations/easings from tokens, not literals
- [ ] Enter=ease-out, leave=ease-in; no linear except loops
- [ ] Springs from tokens (visual duration + bounce), bounce within the surface limit
- [ ] Exits shorter than entries, no bounce on exit
- [ ] Stagger from `--stagger`, capped by `--stagger-cap` (300ms)
- [ ] transform/opacity only; reduced-motion variant exists
