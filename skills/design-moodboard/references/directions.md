# Directions — three that really differ, presented so the user can choose

Three variations of one palette are not a moodboard. Each direction is a whole answer to the
brief, and the three spread across the space of credible answers.

## The six axes

<!-- id: MB-AXES -->
| Axis | What changes | Read it from |
|---|---|---|
| 1. Hue and temperature | primary hue, tint of the neutrals, warm or cool surfaces | `colors.primary`, `colors.surface` |
| 2. Type genre | grotesque, humanist sans, serif, slab, mono; one family or a pair | `typography.display`, `typography.body` |
| 3. Shape | square, soft or pill corners | `rounded.*` |
| 4. Depth | flat with rules, soft shadow, layered surfaces | `elevation`, `surface-*` steps |
| 5. Density and rhythm | spacing scale, row height, DENSITY dial | `spacing.*`, `dials.density` |
| 6. Motion and accent | MOTION dial; one accent or none | `dials.motion`, `accent` |

Every pair of directions differs on at least four axes (`MB-REALLY-DIFFERENT`). Changing only
the hue is one axis, however different the screenshots look.

## How to spread three directions

- **The plain reading.** What the brief asks for, done well. Often the safest to build.
- **The strongest adjective, pushed.** Take the one word of the brief that matters most
  ("civic", "fast", "trustworthy", "playful") and let it drive type and shape.
- **The constraint, answered differently.** Take a hard constraint (older users, dense data,
  cheap phones, a dark venue) and make it the organizing idea instead of a patch.

Each direction gets a short name in the product's language and one line, "what sets it apart",
written as a design decision ("one family, cool light surfaces, soft corners, denser rows"), not
as a mood ("modern and clean").

## Derive, don't retrieve

- Hue from the brief: the product's world, its existing brand, its audience's context. Not
  purple by default, not the house palette of the last project (`81-anti-defaults`).
- Type from the reading conditions: long reading, small screens, numbers, languages to cover.
  A serif is a decision about voice, not a shortcut to "premium" (`12-typography`).
- Density from the surface: product screens denser than marketing (`00-brief-read`).
- Accent from the budget: none at MOTION 3 or less; one at most, placed where it earns its
  sentence (`43-accents`). Never on tables, forms, errors, billing or danger zones.
- Dark theme designed as its own set, not inverted (`11-color`): lighter primaries, darker
  on-primary, shadows replaced by rings or lighter raised surfaces.

## Check before you show

Run `moodboard.mjs check`. A pair that fails is fixed by moving lightness (L) first, then
chroma; hue is the identity of the direction, so move it last. Lower the chroma of any color the
script reports outside sRGB: browsers would map it and the ratio would drift.

## Presenting

Show the contact sheet first (current state, if any, then A, B, C), then a table:

| Direction | What sets it apart | Fits the brief because | Costs | Risks |
|---|---|---|---|---|

- **Costs**: font licences and weights to load, components to restyle, dark theme effort.
- **Risks**: long labels in pill buttons (`61-i18n-rtl`), a display face without the glyphs a
  language needs, low density on a data screen, an accent that fights the content.

Ask at most three questions if the choice stalls: which screen matters most, which word of the
brief must be felt first, what must not change. Recommend one when asked, with the reason taken
from the brief, never from taste alone.

## Blending

Blend by whole axes, not token by token: "B's colors and density with A's type". Write it as a
new spec with `kind: "blend"` and `from` naming the source of each axis, run `check` again
(new pairs appear: a primary from B on A's surfaces), build and capture it as a fourth board, and
show it next to its parents before writing `DESIGN.md`.

## After the decision

`moodboard.mjs design-md` writes the chosen spec in the `design-memory` schema with
`Mode: decided (moodboard)`. Keep the boards and the contact sheet in the project
(`docs/moodboard/` or `.atelier/moodboard/`), linked from the Evidence section, so the reasons
behind the look survive the session.
