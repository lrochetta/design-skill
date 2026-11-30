# 3D — Work items, notifications & obligations

Any surface that hands the user things to deal with: alerts, incidents, tasks, approvals,
requests, notifications, suggested savings, deadlines, renewals, invoices to pay. The user came
to clear the pile. Every rule below serves one goal: read an item, decide, act on it in place.

## Why agents fail here by default

They render the pile as a dense list or a table row per item, let a colored dot carry the
severity, truncate the one sentence that explains the problem, push actions into a kebab menu
or a link to "handle it elsewhere", and print "check the provider console" where the data was
available. The user then opens three screens to act on one item.

## Rules (enforceable)

1. **One item, one card.** Each item is its own card, visibly apart from its neighbours (a gap
   of about 12 px, plus the card surface, border, radius and elevation tokens of the project).
   Cards stack in a single column; a table is for records to browse (`32`), not for things to
   resolve.
2. **Severity is said three ways.** A colored rail on the leading edge (non-text contrast
   ≥ 3:1 against the card), an icon, and a word ("Critical", "Due soon", "Info"). Color never
   carries the meaning alone (`20`). The word comes from a fixed scale shared by the product.
3. **Fixed reading order inside the card.**
   - Head: severity, then the title. For anything dated, the due date and the relative delay
     ("in 7 days", "3 days late").
   - Context line: where it comes from, the object it concerns (as a link), when it was raised.
   - Body: the explanation. Collapse it past about eight lines behind a "Show more" control
     that keeps its expanded state and keyboard focus; never cut a sentence without a way to
     read the rest.
   - Notes and comments already attached stay visible, not hidden behind a count.
   - Actions last, under a divider.
4. **Actions live in the card and are real buttons.** An action the user can take on the item
   is a `<button>` inside the card, with an icon and a verb label. No text link sending the user
   to another screen to act, no action reachable only through hover or an overflow menu when
   there are four or fewer. Beyond four, overflow is allowed, with the primary action outside it.
5. **One color per intent, from tokens.** Define an action-intent token set once and reuse it
   everywhere: resolve/done (success hue), delegate or hand to automation (accent hue), comment
   (neutral), snooze/ignore (muted), acknowledge/file (info hue), restore and delete (strong
   neutral; delete keeps its destructive confirmation, `37`). Resting state is a tinted fill with
   a 1.5 px border; a pressed or toggled state (`aria-pressed`) is the solid fill; an action that
   opens a panel exposes `aria-expanded` and shows a ring. Text ≥ 4.5:1 in every state, light
   and dark. Height from the control scale (about 34 px), 44 px under `pointer: coarse`; below
   roughly 760 px wide, two buttons per row.
6. **Show only what the data holds.** A field without a value in the source is omitted, not
   guessed from the body text and not filled with a placeholder that looks like data.
7. **Acting updates the card where it is.** Confirm inline, keep the card in place until the
   user moves on (or animate it out under the motion rules, `23`), and offer undo for snooze,
   file and done (`37`).

## Obligations: a deadline or a cost reads on the spot

A renewal, a subscription, a contract end, an invoice or a recurring cost line states, without
a trip to another tool:

- **what it is** (product, plan, the thing that renews);
- **the period** (monthly, yearly, one-off) and the next date;
- **the amount**, before and after tax when both apply, plus the monthly equivalent for any
  period longer than a month;
- **how it renews**: automatic, manual, or cancellation already scheduled;
- **the payment method** when the source knows it;
- **what depends on it** (the service, site or team that stops working);
- **what happens if it is not renewed**, in one sentence.

A value the sources truly do not have is shown as unknown with the reason ("not returned by the
billing API"), never replaced by "check the provider dashboard" when an API or an invoice holds
the answer.

## Object screens in internal tools (when the brief is a back-office or an operator tool)

- The screen of one object (a server, a project, a customer) fits a desktop viewport of
  1366 × 768 without page scroll; extra depth goes into tabs (`21`), and a long table scrolls
  or paginates inside its own card.
- Every data view has search and filters, including by source or provider when items come
  from several.
- A tab or a page shows its main content as soon as it opens, deep links included (`35`).

Marketing pages and long-form content are exempt from the no-scroll rule.

## Delivery checklist

- [ ] One card per item, separated, single column
- [ ] Severity = rail + icon + word, rail ≥ 3:1
- [ ] Head · context · body (collapsible, state kept) · notes · actions, in that order
- [ ] Actions are in-card buttons with icon + verb, intent colors from tokens, AA in all states
- [ ] Pressed / expanded states exposed with ARIA; 44 px targets on touch
- [ ] No field invented; unknown values named with their reason
- [ ] Obligations show what, period, amounts (and monthly equivalent), renewal mode, payment
      method, dependants, consequence
- [ ] Back-office object screens fit 1366 × 768 with tabs; search and filters on every data view
