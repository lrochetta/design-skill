# Evidence — how a value becomes a token

Every DESIGN.md value is a claim about the product. This file says which claims are allowed.
The ledger record is the same in both modes: **role → value → source → scope → recurrence →
confidence**.

## Ledger columns

| Column | Meaning | Example |
|---|---|---|
| Role | What the value does, in words | "body text on surface", "main action fill" |
| Value | Normalized value (OKLCH, px/rem, ms) | `oklch(0.52 0.17 262)` |
| Source | Where it is declared or observed | `src/styles/tokens.css:12 --color-primary` · `/pricing @1440 button.cta ← app.css .cta` |
| Scope | Where it applies | global · theme:dark · surface:checkout · component:button |
| Recurrence | How often the role uses it | "41 uses in 9 components" · "14 elements, 3 pages, both widths" |
| Confidence | high / medium / low, by the scale below | medium |

## Repository mode — trace order

1. An existing `DESIGN.md`, DTCG/JSON token files, documented guidelines in the repo.
2. Theme layers: CSS custom properties on `:root` / `[data-theme]`, a Tailwind `@theme` block or
   config, a theme object (CSS-in-JS), SCSS/Less variables, a server template's base stylesheet.
3. Shared components (buttons, inputs, cards, nav) and their variants.
4. Representative screens, then one-off styles last.

A source counts only if the product imports, links or renders it. Skip examples, stories that no
screen uses, migrations, generated bundles, vendored libraries, dead branches of a theme.

## Promotion rules

**Repository mode** — a candidate becomes a token when either:
- it is **declared** as a token (custom property, theme entry, DTCG token) **and** at least one
  rendered consumer uses it; or
- it is a raw value that **recurs** with the same role in >= 3 places across >= 2 components.
  Record it as a de facto token and flag the raw uses as drift to tokenize (`82-quality-gates`).

Declared but never used → left out ("dead token"). Used once, outside a shared component → left
out ("one-off"). Near-duplicates (two greys 1% apart doing the same job) → one token, the other
listed as drift.

**URL mode** — a computed value is promoted only when either:
- **agreement:** a stylesheet the page loaded declares, for that element (or the ancestor it
  inherits from), a value that the browser resolves to the same computed value; or
- **recurrence:** the same role shows the same computed value on >= 3 elements across >= 2
  sampled pages or both viewports.

Never from: a screenshot or pixel colour, an inline `style` attribute (one-off by nature),
third-party embeds (cookie banners, chat widgets, iframes, ads), hidden elements.

## Confidence scale

| Level | Repository mode | URL mode |
|---|---|---|
| high | Declared token, used by shared components, same value in every theme it claims | never (intent is unknowable from outside) |
| medium | De facto recurring value, or a declared token with a single consumer | agreement **and** recurrence |
| low | Role ambiguous or sources disagree | agreement **or** recurrence, not both |

**Decided** (moodboard mode, `../../design-moodboard/SKILL.md`): values the user chose from a
moodboard before any code exists. They are intent, not observation: recurrence is `0, not yet in
code` and the first refresh after a build re-rates every row on the repository scale above.

Low values may enter the header, but the ledger marks them and the `design` skill confirms them
with the user before building a new pattern on them.

## Normalizing

- Colors → OKLCH. Keep the original notation in the Source column (`#2f5bd3`). Browsers return
  computed colors mostly as `rgb()`; `scripts/extract-url.mjs` converts them (CSS Color 4
  OKLab math).
- Sizes → the unit the project uses for that role (`rem` for type if the code uses `rem`).
  Computed styles are always px: in URL mode, write px and say so.
- Font stacks → the full stack as declared, not only the first family.
- Name by role (`../../design/references/10-tokens.md`). In URL mode, a custom property name
  seen in a loaded stylesheet (`--brand-600`) may be quoted in Source; it is not proof of intent.

## URL mode — the run

Public pages only, robots.txt respected, no login, default consent (do not click "accept").
Pick up to 3 pages that use different templates (home, a listing, a detail or form). Run
`scripts/extract-url.mjs` (in a disposable container or CI); it renders each page at 390x844 and 1440x900, samples
elements by role, and writes a JSON ledger with an `agreement` and `recurrence` per value.
Add `--scheme dark` for a second pass when the site has a dark theme. It reads http(s) only and
refuses hosts that resolve to loopback, private or link-local addresses (`--allow-private` for
a deliberate intranet read), in the throwaway Playwright container. Turn its promoted rows
into header tokens; keep its rejected rows under "Not promoted" when they look intentional.
Mark the file `Mode: reconstructed from URL`, with the date and the URLs as basis.

## What never goes in

Secrets, API keys, internal hostnames, people's names or e-mails seen in pages, analytics IDs.
