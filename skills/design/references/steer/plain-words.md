# Steer — plain-words

Ask: "unclear", "confusing wording", "rewrite the copy", "plus clair". Every word does work.

## Aim

A reader understands what a screen is for and what each control does, in their own words.

## Moves

1. Buttons: verb plus object ("Send invoice", "Delete 3 files"), never "Submit" or "OK" (`60`).
2. Labels in sentence case, describing the value, not the widget.
3. Errors: what happened, why if useful, how to fix it. No blame, no codes alone (`60`).
4. Links name their destination; no "click here" (WCAG 2.4.4).
5. One word per concept across the product: keep a small glossary and apply it.
6. Numbers, dates and currencies through `Intl` with units; no ambiguous dates (`61`).
7. Front-load: the key fact first in headings, toasts and notifications.

## Checks (must still pass)

- Strings stay externalizable, layout holds with 40% expansion (`61`).
- Accessible names match visible labels (WCAG 2.5.3).
- Voice matches the brand kit or the project's design memory (`90`).

## Limits

- Never change legal text, quotes, user content or the meaning of alt text.
- Never invent facts, figures, testimonials or claims to make copy sound better.
- Keep the user's language; do not translate unless asked.
