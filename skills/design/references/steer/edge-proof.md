# Steer — edge-proof

Ask: "make it robust", "edge cases", "production ready", "blinde-le". Survive real data and
real conditions.

## Aim

The interface holds with any content, any state and any input method. No new decoration.

## Moves: run each case, fix what breaks

- Content: very long words and URLs, names in other scripts, 40% longer translations, RTL,
  empty values, one item, ten thousand items (`61`, `32`).
- States: empty, loading, partial, error, offline, permission denied, stale data (`35`).
- Input: keyboard only, screen reader names, touch, 200% zoom, 320px width (`20`, `22`).
- Preferences: reduced motion, forced colors, dark scheme, larger default font (`23`, `11`).
- Network: slow 3G, failed request, double submit, retry (`33`).
- Media: missing image, slow font, no JavaScript where the page can work without it.

Plain HTML first: native validation attributes, `<form>` that submits without JS, `overflow-wrap:
anywhere` for unbroken strings, `min-width: 0` on grid and flex children.

## Checks (must still pass)

- Overflow wraps or truncates with the full value still readable (title, tooltip or detail).
- No layout shift between states; focus moves to new content or errors after async actions.
- Errors keep what the user typed and say how to fix it (`60`).
- The detector (`82`) and the pre-flight (`80`) still pass.

## Limits

- Never truncate data without a way to read all of it.
- No fake data, demo fallbacks or swallowed errors in production code.
- Harden adds no visual decoration.
