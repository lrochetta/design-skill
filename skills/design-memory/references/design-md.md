# DESIGN.md — format and template

DESIGN.md follows the open design.md format (google-labs-code/design.md, version `alpha`) so any
tool that reads that format reads ours. Atelier adds two things the format allows: OKLCH values
and an `## Evidence` section (unknown sections are preserved by the format).

## The YAML header (normative)

Allowed top-level keys: `version`, `name`, `description`, `colors`, `typography`, `rounded`,
`spacing`, `motion`, `components`, `omitted`. Nothing else at the top level; each key once.

```yaml
---
version: alpha
name: Harbor Console
description: Operations console for port logistics teams.
colors:
  surface: "oklch(0.985 0.004 250)"
  surface-raised: "oklch(1 0 0)"
  text: "oklch(0.24 0.02 255)"
  text-muted: "oklch(0.48 0.015 255)"
  border: "oklch(0.9 0.008 255)"
  primary: "oklch(0.52 0.17 262)"
  on-primary: "oklch(0.99 0 0)"
  danger: "oklch(0.55 0.2 27)"
  dark:
    surface: "oklch(0.2 0.01 255)"
    text: "oklch(0.93 0.01 255)"
typography:
  body:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  heading-lg:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: 2rem
    fontWeight: 600
    lineHeight: 1.2
rounded:
  sm: 4px
  md: 8px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
motion:
  quick:
    duration: 150ms
    timingFunction: "cubic-bezier(0.2, 0, 0, 1)"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    padding: 12px
omitted:
  - section: Voice & Content Strategy
    reason: Kept in PRODUCT.md
---
```

Value rules: colors as quoted `oklch(L C H)` (L 0–1, three decimals; C three decimals; H one
decimal; `/ alpha` when below 1). Dimensions in `px`, `rem` or `em`; durations in `ms`.
References are `{group.token}` and must point to a value, not a group (components may point to
a typography entry). Groups such as `dark` only organize: they flatten to `colors.dark.surface`.
Never let a flat name collide with a grouped one (`primary-light` and `primary.light`).

## Mapping to W3C DTCG (2025.10)

The header is the readable layer; DTCG JSON is the exchange layer for Style Dictionary
(`../../design/references/10-tokens.md`). One header entry = one DTCG token:

| DESIGN.md | DTCG `$type` | DTCG `$value` shape |
|---|---|---|
| `colors.*` | `color` | `{ "colorSpace": "oklch", "components": [L, C, H] }` (+ `alpha`) |
| `rounded.*`, `spacing.*` | `dimension` | `{ "value": 8, "unit": "px" }` |
| `typography.*` | `typography` | `fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing` |
| `motion.*.duration` | `duration` | `{ "value": 150, "unit": "ms" }` |
| `motion.*.timingFunction` | `cubicBezier` | `[0.2, 0, 0, 1]` |
| `components.*` | component tier | aliases to the semantic tokens above |

When the project already has a DTCG file, that file is the source: DESIGN.md mirrors its
semantic tier, and each ledger row cites the DTCG path.

## The body (sections in this order; omit what is empty, list it in `omitted`)

`## Overview` · `## Colors` · `## Typography` · `## Layout` · `## Elevation & Depth` ·
`## Shapes` · `## Motion` · `## Voice & Content Strategy` · `## Components` ·
`## Do's and Don'ts` · then Atelier's `## Evidence` last.

Prose explains when and why: "`primary` is reserved for the one main action per view". It names
tokens; it never restates a value. Shadows, breakpoints and z-layers have no header key: write
them in their section as plain CSS and add a ledger row.

## The Evidence section

```markdown
## Evidence

- Mode: repository | reconstructed from URL | decided (moodboard)
- Basis: commit 3f2a9c1 on main, 2026-11-30
- Watched sources: src/styles/tokens.css, src/styles/app.css, src/components/ui/
- Product context: PRODUCT.md (confirmed 2026-11-30)

| Token | Role | Value | Source | Scope | Recurrence | Confidence |
|---|---|---|---|---|---|---|
| colors.primary | main action fill | oklch(0.52 0.17 262) | tokens.css:12 `--color-primary` (#2f5bd3) | global | 41 uses, 9 components | high |

Not promoted: `#ff6a00` (promo banner only, 1 use) · `--legacy-blue` (declared, never used)
```

Every header token has exactly one ledger row. Columns are defined in `evidence.md`.

## Validation (tick before you hand the file over)

- [ ] Header parses as YAML; only the allowed top-level keys, each once
- [ ] Every color is a valid CSS color, written as OKLCH; every dimension/duration has its unit
- [ ] Every `{reference}` resolves to an existing value; no flat/grouped name collision
- [ ] Sections present are in the canonical order; missing ones are listed in `omitted`
- [ ] Every header token has one ledger row, and no row lacks source or confidence
- [ ] Contrast of the documented text/surface pairs checked (`../../design/references/11-color.md`);
      failures are listed in Do's and Don'ts, not hidden
- [ ] No secret, credential or personal data
