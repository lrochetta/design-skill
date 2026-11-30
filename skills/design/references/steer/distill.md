# Steer — distill

Ask: "simplify", "too much", "épure", "strip it down". Same job, fewer parts.

## Aim

Every remaining element serves a task the brief names. Nothing the user needs disappears.

## Moves

1. Inventory the screen: each element, the task it serves, how often that task happens.
2. Delete what serves no task. Merge duplicates (two links to the same place become one).
3. Move rare options behind progressive disclosure (`details`/`summary`, a secondary page),
   keeping them reachable by keyboard.
4. One idea per sentence; cut adjectives that carry no fact (`60`).
5. Collapse visual variants: one button style per role, one card style per content type.

Works the same in a server template or a component: the inventory is about content, not code.

## Checks (must still pass)

- Every task of the brief is reachable in the same number of steps or fewer.
- The removal list is written down, each line with its reason or new place (same rule as the
  `redesign` content inventory). Nothing is lost silently.
- Empty, loading and error states still exist (`35`).
- Labels survive: an icon never replaces a text label that carried meaning (`15`).

## Limits

- Never remove legal or price information, consent controls, terms, or anything the user needs
  to decide (`83`, `3B`).
- Never remove accessibility features: skip link, labels, headings, focus styles.
- Do not hide primary navigation to save space.
