---
name: redesign
description: >
  Redesign or refactor the look and feel of an existing live site or app while preserving what
  works. Use when the user asks to redesign, refresh, modernize, rebrand, or overhaul an
  existing interface (as opposed to building new from scratch). Handles the audit-first
  protocol, preserve-vs-overhaul decision, token/IA migration, and flags SEO/migration risk.
  Reads the design engine's reference modules on demand.
license: MIT
metadata:
  project: atelier
  version: "0.6.1"
---

# Redesign — change an existing product safely

Redesign is not greenfield. There is an existing brand, IA, content, SEO surface, and user
muscle-memory. Break those carelessly and the redesign fails even if it looks better. Audit
first, change deliberately. Modules at `../design/references/`.

## Protocol

1. **Audit the current state before proposing anything.**
   - Read the project memory first (`../design-memory/SKILL.md`). A fresh `DESIGN.md` is the
     token baseline; missing or stale, write or refresh it now: it is the "before" column.
     `PRODUCT.md`'s Surfaces table is the skeleton of the content inventory (one section each).
   - Extract current design tokens (colors, type, spacing, radius), brand assets, and voice
     (`../design/references/90-brand-kit.md`, `10-tokens.md`). Honor an existing brand — don't
     invent over it.
   - Map current IA and key flows (`50-ux-research-flows.md`, `36-nav-ia-search.md`).
   - Inventory the surfaces (`3x` modules) and their states (`35-states.md`).
   - **Write the content inventory, screen by screen**, before touching anything: every figure,
     series, column, label, date, filter, sort, link, action, and the empty and error states.
     One line per element, with where it shows today. This list is the contract of the redesign.
   - Run a design review (`../design-review` skill) to know what's actually broken vs merely
     dated. Separate the two.

2. **Decide the mode:**
   - **Preserve** — keep IA, URLs, content structure; refresh visual layer (tokens, type,
     spacing, components). Lower risk. Most "redesigns" should be this.
   - **Overhaul** — rework IA/flows/surfaces too. Higher risk; justify it against user goals
     (`50`), and plan migration.
   State which mode and why.

3. **Migrate deliberately:**
   - **SEO is the #1 redesign risk.** Preserve URLs or set up 301s; keep semantic structure,
     headings, metadata, structured data; don't drop indexed content. Flag this explicitly to
     the user before shipping an overhaul.
   - Preserve or consciously improve user muscle-memory: don't move core actions without reason.
   - Migrate tokens as a system (`10`), not ad-hoc restyling — this is the moment to fix drift
     (`82`).
   - Keep accessibility at least as good as before; a redesign that regresses a11y is a
     regression (`20`–`23`).

   Unsure of the new look? Run `../design-moodboard/SKILL.md` in redesign mode: a current-state
   board plus directions, side by side, before any code.

4. **Build the new version** with the `design` skill (dials + surface modules + pre-flight),
   reusing extracted brand tokens.

5. **Verify against the old:** design review + pre-flight (`80`) + quality gates (`82`), and
   confirm no SEO/a11y/flow regressions. Run the visual check (`../design/references/84-visual-check.md`)
   on the old and the new version with the same matrix, side by side: a capture that got worse
   (contrast, layout shift, a missing element, the hero still frame) is a regression.
6. **Close the inventory.** Tick every line of the step-1 inventory with the place it lives
   now (tab, "See all" dialog, tooltip, equivalent table). An element judged redundant may
   change form or place; it never vanishes. If it does not fit the new layout, it stays anyway
   (one more tab or dialog) and the report says so. An unticked line is a failed redesign.
   Then refresh `DESIGN.md` (basis = the redesign commit) and link the closed inventory from
   `PRODUCT.md`'s Surfaces table.

## Rules

- Audit before proposing. Never redesign blind.
- Default to preserve; justify any overhaul against user goals.
- SEO + a11y must not regress — flag both explicitly.
- Extract and honor the existing brand; fix drift via the token system, not by restyling.
- **No data loss.** Nothing a screen showed or allowed before disappears; the before/after
  inventory proves it and is saved in the project docs.

## Output

An audit summary (current tokens/IA/issues) and the content inventory → mode decision +
rationale → migration plan (SEO/a11y/muscle-memory risks flagged) → the redesigned
implementation → verification, with the inventory ticked line by line.
