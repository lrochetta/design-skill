# Steer — amplify

Ask: "more punch", "too bland", "too safe", "plus audacieux". Load with the current design read.

## Aim

Make one thing unmistakably the focus. Bolder means a sharper hierarchy, not more decoration.

## Moves (pick two or three, in this order)

1. Name the focal element of the view (headline, key number, primary action). Change only it
   and what competes with it.
2. Widen the type contrast: one step up the scale for the focal text, weight 650–800 against
   body 400 (`12`). Never a third family.
3. Spend one accent: a saturated token on at most a tenth of the area, on the focal element.
4. If VARIANCE allows, raise it by at most 2: an asymmetric split, a tighter crop, a larger
   image. The grid still holds (`13`).
5. Remove or mute the two elements that compete most with the focus.

Plain CSS is enough: custom properties for the scale and accent, `clamp()` for the display
size, grid for the split. Framework code only swaps the tokens.

## Checks (must still pass)

- Text contrast at rest, accent included: 4.5:1 body, 3:1 large text and UI (`11`, `20`).
- Larger type reflows at 320px and 200% zoom without overflow (`20`).
- No layout shift from the new size (reserve space, `font-display`) (`71`).
- The `81` scan stays clean: amplifying is not a gradient, a glow, an orb or a new animation.

## Limits

- MOTION dial unchanged unless asked; never add motion to look bold.
- Product surfaces: amplify applies to the page header zone only; tables, forms and data stay calm.
- One accent hue. If the brief has a brand color, the accent is that color.
