# Steer — adapt

Ask: "make it work on mobile", "responsive", "tablet", "adapte au mobile". Same tasks on a
small touch screen, not a shrunken desktop.

## Aim

The main task is the first thing on a phone and every action is reachable with a thumb.

## Moves

1. Reorder by task: the primary content and action first; secondary panels below or behind
   a disclosure (`38`).
2. Components adapt to their container with `@container`; the page with a few `@media`
   breakpoints (`13`, `71`).
3. Targets at least 44px on touch; spacing between adjacent targets (`20`, `38`).
4. Replace hover-only affordances with visible controls; keep hover as an extra.
5. Tables: priority columns, stacked rows, or a labelled horizontal scroll region with
   `tabindex="0"` (`32`).
6. Inputs: right `type`, `inputmode`, `autocomplete`, font-size 16px or more (`33`).
7. Fixed bars respect `env(safe-area-inset-*)`; the primary action sits in the thumb zone.
8. Images: `srcset` and `sizes` so the phone downloads the phone size (`16`).

## Checks (must still pass)

- 320px wide without horizontal page scroll, except data regions (WCAG 1.4.10).
- Zoom allowed: no `user-scalable=no` or `maximum-scale=1`; orientation not locked.
- Focus order follows the new visual order (WCAG 2.4.3).
- LCP image sized for the viewport; no layout shift on rotation.

## Limits

- Do not drop features on mobile without another way to reach them.
- No separate mobile site; one codebase, one URL.
- Do not shrink text below the body size to make things fit.
