# Steer — quieter

Ask: "too busy", "too loud", "calm it down", "plus sobre". Load with the current design read.

## Aim

Lower the noise so content leads. Remove layers before you lower contrast.

## Moves (in this order)

1. Count the decorative layers (shadow, border, background tint, icon, badge, animation) on a
   typical card or row. Keep one or two.
2. Elevation to one or two levels; borders to a hairline token or none (`14`).
3. Color to meaning only: the accent marks the primary action and state, nothing else (`11`).
4. Motion to feedback only: hover, press, state change; drop entrance effects (`40`).
5. Merge labels that repeat what the heading says; cut eyebrows and helper text that add
   nothing (`60`).
6. Spacing: tighter inside groups, more between groups, so grouping replaces boxes (`13`).

## Checks (must still pass)

- Text contrast at rest stays at 4.5:1; component boundaries and focus rings at 3:1
  (WCAG 1.4.11). Quiet is never grey on grey.
- Controls still look operable without hover: shape, label, contrast (`38`).
- State is never carried by color alone: errors keep an icon and text (`20`).
- One focal point remains per view.

## Limits

- Do not hide actions behind hover or overflow menus to look clean.
- Do not remove error, warning or destructive styling.
- Keep focus indicators exactly as visible as before.
