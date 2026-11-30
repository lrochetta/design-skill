# 23 — Motion accessibility

Motion can delight and it can make people physically ill (vestibular disorders). The line is
mechanical: respect the user's stated preference and cap the aggressive stuff.

## Rules (enforceable)

1. **Respect `prefers-reduced-motion: reduce` by replacing, not erasing.** Movement (slide,
   scale, parallax, zoom) becomes a short fade (≤150ms) or a color change, so the state change
   is still seen. Write the reduced variant first and add movement only for users who did not
   ask for less:
   ```css
   .panel { opacity: 0; transition: opacity var(--duration-fade) var(--ease-in); }   /* everyone */
   .panel.is-open { opacity: 1; transition-timing-function: var(--ease-out); }
   @media (prefers-reduced-motion: no-preference) {
     .panel { transform: translateY(.5rem);                    /* exit: shorter, ease-in, no bounce */
       transition: opacity var(--duration-fast) var(--ease-in), transform var(--duration-fast) var(--ease-in); }
     .panel.is-open { transform: none;                          /* entry: spring */
       transition: opacity var(--duration-base) var(--ease-out),
                   transform var(--spring-ui-duration) var(--spring-ui); }
   }
   ```
   The transition of the state being entered runs, so `.is-open` holds the entry and `.panel` the exit.
   A global `*` kill switch is only a backstop for third-party CSS: it also erases your fades
   and focus feedback, so don't build on it.
2. **Essential vs decorative.** Essential motion conveys state/feedback (a spinner, a
   progress bar). Decorative motion (parallax, autoplay carousels, big scroll reveals) must
   fully stop under reduced-motion.
3. **No flashing > 3 times per second** (WCAG 2.3.1) — seizure risk. No exceptions.
4. **The worst offenders for vestibular triggers:** large parallax, spinning/zooming scroll
   effects, autoplaying background video, big directional slides across the viewport. Under
   reduced-motion, replace with a simple fade or nothing.
5. **Autoplay is pausable.** Carousels/video that move automatically need a visible
   pause/stop control (WCAG 2.2.2) and should not autoplay under reduced-motion.
6. **Keep interaction feedback fast.** ≤200ms for direct-manipulation feedback, ≤300ms for
   most UI transitions — long animations feel broken and increase exposure time for anyone
   motion-sensitive (`40-motion-system.md`).
7. **Prefer opacity/transform** (compositor-friendly) so even allowed motion is smooth and
   short, not janky.
8. **Hover effects only where hover exists:** wrap them in
   `@media (hover: hover) and (pointer: fine)`; touch users get the same information without it.
9. **Press feedback works from the keyboard.** A pressed state driven by `pointerdown` alone
   is mouse-only: drive it from `:active` plus a keyboard path (Enter/Space on a real `<button>`),
   and never make the action wait for the animation.
10. **Never hijack native scroll.** No library that replaces wheel/touch scrolling or changes
    its speed, no scroll-jacking between sections; `scroll-behavior: smooth` only under
    `no-preference`.
11. **Split text stays readable.** Text cut into animated pieces keeps one accessible string
    (the original text for assistive tech, pieces `aria-hidden`), and is never split per letter
    in a way a screen reader spells out.

## Framework note

- Motion (`motion/react`): `<MotionConfig reducedMotion="user">` drops transform and layout
  animation but keeps opacity — the replace-not-erase rule; `useReducedMotion()` to branch.
- GSAP: create ScrollTrigger/parallax inside `gsap.matchMedia()` on
  `(prefers-reduced-motion: no-preference)` so it never starts for reduced-motion users and is
  reverted if the setting changes (`42`).

## Delivery checklist

- [ ] Reduced variant written first: movement replaced by a ≤150ms fade, not erased
- [ ] Decorative motion fully stops under reduced-motion; essential motion still works
- [ ] Hover effects behind `(hover: hover) and (pointer: fine)`; press works from the keyboard
- [ ] Native scroll untouched; split text readable as one string
- [ ] Nothing flashes >3×/sec
- [ ] Autoplaying motion has a pause control and is off under reduced-motion
- [ ] Interaction feedback ≤200ms, transitions ≤300ms
