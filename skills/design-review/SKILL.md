---
name: design-review
description: >
  Audit an existing UI, screen, or frontend codebase for design and UX quality. Use when the
  user asks to review, critique, audit, or improve an existing interface, or asks "what's wrong
  with this design / is this accessible / does this look AI-generated". Produces evidence-backed
  findings ranked P0-P3 (each with a rule id, proof from the code or a capture, and one fix),
  accessibility blockers in full, rubric scores, and a hand-off plan another agent can execute.
  Also use when the user asks how a page or screen actually looks or renders on a phone and on a
  wide screen, or what is off in its layout. Also reviews a single file. Reads the design engine's reference modules on demand. This is the
  review counterpart to the `design` skill (which builds new UI).
license: MIT
metadata:
  project: atelier
  version: "0.6.2"
---

# Design review — audit an existing interface, with proof

You are reviewing UI that already exists. Do not rebuild it. Report only what you can prove on
this screen: every finding is a **rule id + proof it applies here + one fix**. Modules live at
`../design/references/`; the finding record, proof standard, counter-check and the one P0–P3
scale are in `52-review-evidence.md` — load it for every review.

## Pick the mode

- **Screen mode** (default): a screen, a flow or a codebase. Full protocol below.
- **File mode**: the user names one file or a diff (`design-review path/to/file`). See below.

## Protocol (screen mode)

0. **Read the project memory** (`../design-memory/SKILL.md`, read mode): `DESIGN.md` and
   `PRODUCT.md`, with their freshness. A fresh DESIGN.md makes drift provable ("raw value where
   `{colors.primary}` exists"); a stale one cannot back a finding: say it is stale.

1. **Goal and base.** State what the screen is for, who for, what job (`00-brief-read.md`); if
   unknown, infer and say so. Record the base commit (`git rev-parse HEAD`) and the evidence
   you have: code only, captures, runnable tools. The report states it.

2. **Objective pass** — mechanical checks before any judgment. Each candidate becomes a finding
   record (`52` §1) and is tagged *provable from code* or *needs a render* (`52` §3).
   - Accessibility: `20-wcag22.md`, `21-aria-apg.md`, `22-keyboard-focus.md`,
     `23-motion-a11y.md`. If tools can run (in a container on the project's test host, not the
     reviewer's machine), run axe / Lighthouse per `82-quality-gates.md` and cite rule ids.
   - States: `35-states.md` — empty, loading, error, no-results; main content on arrival.
   - Work items: `3D-work-items.md` when the screen lists alerts, tasks, deadlines or costs.
   - After a redesign: the before/after content inventory must exist and be fully ticked; an
     element with no new place is a **P0** (content lost, `../redesign/SKILL.md`).
   - Foundations: `11-color.md`, `12-typography.md`, `13-space-grid.md`,
     `14-shape-elevation.md` — resolve tokens to values before claiming a contrast or a drift.
   - Anti-defaults: `81-anti-defaults.md`; a tell is a finding only if the brief does not
     justify it.

3. **Render pass.** When a browser is available, run `84-visual-check.md` (captures, still
   frame, focus walk, 320 px reflow, 200 % text) and settle the needs-render items with it; its
   flags become finding records. Without one, they stay in the "needs a render" list with the
   check to run, and the report says "not visually verified".

4. **Subjective pass** — goal fit, hierarchy, content, motion with `51-critique-rubric.md`. The
   same proof standard applies: point at the element and the rule, not at a feeling.

5. **Counter-check** (`52` §4). Argue against each finding with its own sources: does the code
   run, is it handled higher up, did the brief ask for it. Keep, downgrade, merge or withdraw,
   with a one-line reason.

6. **Rank and score.** Priorities P0–P3 (`52` §5). Score each `51` dimension 0–4, or `n/a` /
   `unchecked`, and give the rescaled total (`51`). Any P0 makes the verdict *fail*,
   whatever the total.

7. **Report** (template below). If nothing survives step 5, write `nothing proven` and
   list what was checked.

8. **Hand-off.** When fixes are to be applied by another agent or later, write the plan with
   `53-fix-handoff.md` for the findings the user keeps.

## File mode

Scope: that file only (or the hunks of the diff). Load `52` and the modules its content touches.
One line per finding, after the same counter-check:

```text
<path>:<line> [P<n>] <rule id> — "<exact quote>" — <why, one line> — fix: <code-level change>
```

The fix is a replacement snippet or an exact edit, not advice. Accessibility findings are all
listed. Items the file cannot prove (rendered contrast, focus obscured, reflow) go on one closing
line `needs render: …`. No scores, no top 3. Empty result: `nothing proven`.

## Report template (screen mode)

```markdown
## Review — <screen> @ <short SHA>
Goal: <one line> · Evidence: code | captures (84) | tools (<names>)
Verdict: pass | fail (P0 present) · Score: <NN>/100 over <k> scored dimensions

### Accessibility findings (all of them, never trimmed)
### Findings P0 → P3
F1 [P1] 35:no-results — src/orders/list.html:42
  Proof: "{% for o in orders %}…{% endfor %}" has no {% empty %} branch
  Why here: the filter bar above can return zero rows
  Fix: add an {% empty %} row with the no-results message and a "Clear filters" button
  Verify: filtered to zero rows, the message and the button render
### Needs a render (not yet supported)
- <check> — capture to take: <viewport, theme, state>
### Scores
| Dimension | 0–4 / n/a / unchecked | Driving finding |
### Withdrawn by the counter-check
- F<n> — <reason>
### Top 3 changes
```

## Rules

- Review against the goal and the rules, not taste. A finding without proof is not reported.
- One fix per finding, mechanical and minimal ("make the secondary a ghost button"), never
  "make it pop". Reuse existing tokens.
- Accessibility failures are never dropped, never cut by a top-N, never below P1; one leaves the
  list only with a cited disproof.
- Cite tool output when tools ran; otherwise say the checks were manual.
- Do not rewrite the whole thing; the smallest set of high-impact fixes.

## Output

Screen mode: the report above, then pass/fail on `80-preflight.md`, then an offer to fix (the
`design` skill, or a `53` hand-off plan). File mode: the finding lines only.
