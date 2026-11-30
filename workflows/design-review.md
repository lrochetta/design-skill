# Workflow — design-review

Audit an existing interface and return findings that each carry proof. Callable as
`/design-review` (screen mode) or `/design-review <file>` (file mode). Drives the
`design-review` skill; the finding record, counter-check and the P0–P3 scale are in
`52-review-evidence.md`.

## Steps

1. **Goal and base** — what the screen is for, who for, what job (`00-brief-read.md`); record
   the base commit and the evidence available (code, captures, tools).

2. **Objective pass** (mechanical, first). Each candidate: rule id, `path:line` quote or tool
   output, one fix; tagged *provable from code* or *needs a render*.
   - Accessibility: `20`–`23`. If code is runnable, execute `@axe-core/playwright` +
     Lighthouse (`82`) in a container on the test host and record rule ids and selectors.
   - States: `35`. Foundations: `11`–`14`, tokens resolved to values. Anti-defaults: `81`.

3. **Render pass** — `84-visual-check.md` (captures, still frame, focus walk, 320 px reflow,
   200 % text) for the needs-render items; without a browser, list them as "needs a render".

4. **Subjective pass** — hierarchy, goal fit, motion, content via `51-critique-rubric.md`.

5. **Counter-check** (`52` §4) — look for the evidence that would clear each finding; keep,
   downgrade, merge or withdraw with a reason.

6. **Rank and score** — P0–P3; 0–4 per `51` dimension with `n/a` / `unchecked`; rescaled total.

7. **Report** — template in the skill; `nothing proven` when nothing survives.

8. **Hand-off** — for the fixes kept, a `53-fix-handoff.md` plan, or the `design` skill.

## Success criteria

Every accessibility finding listed in full; every reported finding has a rule id, proof on this
screen and one fix; nothing reported that the counter-check cleared; needs-render items
never presented as verified; tool output cited when tools ran.
