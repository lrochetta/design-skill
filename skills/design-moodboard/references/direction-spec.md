# Direction spec — the JSON a board is built from

One file per direction. Keys mirror the `DESIGN.md` header (`../../design-memory/references/design-md.md`)
so the chosen spec converts to it without translation. `moodboard.mjs check` validates all of it.

## Top level

| Key | Required | Content |
|---|---|---|
| `format` | yes | `1` |
| `id` | yes | `a`, `b`, `c`, `blend-1`… (lowercase, digits, dashes) |
| `kind` | no | `direction` (default), `blend` (then `from`: axis → source id), `current` (made by the script) |
| `name` | yes | short name, in the product's language |
| `lang` | yes | BCP 47 tag of the content (`fr`, `en-GB`); numbers are formatted with it |
| `brief`, `read` | yes | the brief in one sentence; the design read (kind · audience · family) |
| `differs` | yes | one line, the design decisions that set it apart |
| `dials` | yes | `{ "variance": 1-10, "motion": 1-10, "density": 1-10 }` |
| `colors` | yes | the 13 roles below, `oklch(L C H)` only; `colors.dark` holds the dark set |
| `typography` | yes | roles `display`, `heading`, `body`, `label`, `numeric`: `fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, optional `letterSpacing`, `textTransform` (board only) |
| `fonts` | no | `[{ "family", "weight", "style", "src" }]`, `src` a local woff2 path (relative to `--font-root` or to the spec) |
| `rounded`, `spacing` | yes | named dimensions in px, rem or em (`sm`, `md`, `lg` are used by the board) |
| `elevation` | no | `raised` and `raised-dark` as CSS `box-shadow` (goes to DESIGN.md prose: no header key) |
| `motion` | no | `{ "quick": { "duration": "140ms", "timingFunction": "cubic-bezier(…)" } }` |
| `accent` | no | `null` or `{ "id", "slot", "why", "css" }`, see below |
| `imagery` | yes | the image direction in words: subjects, framing, light, what never appears |
| `voice` | yes | `tone`, `headline`, `lead`, `button`, `secondary`, `error`, `empty`, `emptyAction` |
| `content` | yes | `card`, `field`, `table`, `alerts`, `figures`, `emptyHint`: real content from the brief; `card.badge` is a visible label (required with A1 on the card) |

## Color roles and the pairs that must pass

Roles: `surface`, `surface-raised`, `surface-sunken`, `text`, `text-muted`, `border`,
`border-strong`, `primary`, `on-primary`, `focus`, `danger`, `success`, `warning`.

<!-- id: MB-PAIR-LIST -->
| Foreground / background | Minimum | Why (WCAG 2.2) |
|---|---|---|
| `text` on `surface`, `surface-raised`, `surface-sunken` | 4.5:1 | body text (1.4.3) |
| `text-muted` on `surface`, `surface-raised` | 4.5:1 | hints and meta are text too |
| `primary` on `surface`, `surface-raised` | 4.5:1 | links and outline-button labels |
| `on-primary` on `primary` | 4.5:1 | primary button label |
| `border-strong` on `surface-raised` | 3:1 | field boundary (1.4.11) |
| `focus` on `surface`, `surface-raised` | 3:1 | focus ring (1.4.11, 2.4.13) |
| `danger` on `surface-raised` | 4.5:1 | error message text |
| `success`, `warning` on `surface-raised` | 3:1 | status icon and rail, always with a word |

`border` is decorative (separators) and has no minimum; never use it alone to outline a field.
The script computes ratios from the tokens with the CSS Color 4 OKLab conversion; the visual
check then measures the rendered page, so a token and its rendering are both verified.

## Accent

`slot` is where the board shows it: `cta` (hero primary button), `headline` (hero title),
`card` (the featured card), `success` (the success alert icon). `id` is the card number in
`../../design/references/43-accents.md` (`A1`–`A8`); the board marks the element
`data-motion-accent="<id>"` so the runtime probe applies that card's paint waiver. `css` carries
the card's recipe from `43-accents-recipes.md`, scoped to `.mb-accent`; its timing reads tokens:
the board's `var(--dur)` and `var(--ease)` (from `motion.quick`), or a long accent duration set
once in `:root` as the recipe does. The check refuses an accent at MOTION 3 or less, an unknown
`id`, a recipe without a `prefers-reduced-motion` branch, an `infinite` animation, a literal
duration, delay or easing (`PF-MOTION-TOKENS`), or any external URL.

## Fonts

Family names are quoted by the script, so `Source Sans 3, Segoe UI, sans-serif` is safe. Give
the full fallback stack: it is what renders when a file is missing, and the board footer lists
each face with its status (`loaded`, `error`) so a fallback is never mistaken for the choice.
Use only fonts whose licence allows embedding (OFL, the project's own licence).

## Minimal skeleton

```json
{
  "format": 1, "id": "a", "name": "…", "lang": "en", "brief": "…", "read": "…", "differs": "…",
  "dials": { "variance": 5, "motion": 3, "density": 5 },
  "colors": { "surface": "oklch(0.98 0.005 95)", "…": "…", "dark": { "surface": "oklch(0.2 0.01 95)", "…": "…" } },
  "typography": { "display": { "fontFamily": "…", "fontSize": "2.5rem", "fontWeight": 700, "lineHeight": 1.1 }, "…": {} },
  "rounded": { "sm": "4px", "md": "6px", "lg": "10px" }, "spacing": { "xs": "4px", "sm": "8px", "md": "16px", "lg": "24px", "xl": "48px" },
  "accent": null, "imagery": "…",
  "voice": { "headline": "…", "lead": "…", "button": "…", "secondary": "…", "error": "…", "empty": "…", "emptyAction": "…" },
  "content": { "card": {}, "field": {}, "table": { "caption": "…", "columns": [], "numeric": [3], "rows": [] }, "alerts": {}, "figures": [] }
}
```

A complete worked set (brief and three directions) lives in the repository's
`tests/design-moodboard/sample/`; read it for shape, never reuse its values for another brief.
