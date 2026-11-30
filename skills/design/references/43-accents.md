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
3. **Only from this catalogue.** A new accent needs a full card (format in `43-accents-recipes.md`) and a demo captured
   in normal and reduced motion before it is used.
4. **Automatic play ends within 5 s** or gets a visible pause control (WCAG 2.2.2). Loops run only
   while the user hovers or focuses, or have a pause button (A8).
5. **Reduced-motion variant is written first**, then the motion. Under `reduce` the accent is
   replaced (still state, or a fade ≤150ms), never just broken.
6. **Accents never carry meaning.** Contrast passes at rest without them; removing every accent
   loses no information.
7. **No CLS, LCP untouched.** An accent never changes layout and never hides the LCP element.

**Cost labels:** *composite* = only `transform`/`opacity` change (GPU, cheapest); *paint* = an
area repaints each frame (CPU, keep small and short); *layout* = forbidden.

## Catalogue index

Load `43-accents-recipes.md` only for the accent you are building (full card, recipe, reduced
variant, cost, pass criterion, framework notes).

| # | Accent | Where | Never |
|---|---|---|---|
| A1 | Glowing border | the one recommended card or CTA | two per page; product surfaces |
| A2 | CTA sheen | primary hero/closing CTA, one pass | secondary/destructive buttons; loops |
| A3 | Pointer spotlight | marketing card grids, fine pointers | touch; dense data |
| A4 | KPI counter | marketing stats below the fold | live, financial, operational figures |
| A5 | Line-by-line reveal | one below-the-fold heading | the LCP element; per-character text |
| A6 | Shared element (View Transitions) | gallery/list → detail | every navigation; > 2 named elements |
| A7 | Drawn check / icon swap | copy, save, "added" (feedback, off-budget) | unannounced; resizing labels |
| A8 | Logo marquee with pause | marketing logo band | readable content; no pause button |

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
