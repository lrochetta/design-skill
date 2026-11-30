# 52 — Evidence-based review (proof, falsification, priority)

How `design-review` turns a suspicion into a finding it can defend. A finding is a claim about
*this* screen; it needs a rule, proof that the rule applies here, and one fix. Anything less is a
note, and notes do not ship in the report. Grounding: W3C ACT Rules Format (a rule has an
applicability and an expectation) and EARL outcomes (passed, failed, inapplicable, cantTell,
untested) — see `docs/sources.md`.

## 1. The finding record

| Field | Content |
|---|---|
| `id` | `F1`, `F2`… stable within the report |
| `rule` | `<module>:<slug>` of the rule broken, e.g. `20:target-size`, `35:no-results`, `81:three-equal-cards`; add the WCAG SC when one applies (`WCAG 2.5.8`). If the reference line carries a `rule:` id comment, use that id. |
| `priority` | P0–P3 (§5) |
| `where` | `path:line` (code) or capture file + viewport + region |
| `proof` | the exact quote, computed value, capture observation or tool output (§2) |
| `why here` | one line: how the proof meets the rule's applicability on this screen |
| `fix` | one change, the smallest that satisfies the rule, using existing tokens |
| `verify` | how a second agent confirms it is fixed (grep, axe rule, re-capture) |
| `status` | `supported` · `needs render` · `withdrawn` |

## 2. What counts as proof

- **Code** — the exact text, copied, with `path:line` at the reviewed commit. For a value
  (colour, size, spacing) resolve the token chain to the final value and show it: "`--fg-muted`
  → `oklch(0.62 0 0)` on `--bg` → `oklch(0.98 0 0)` ≈ 3.4:1".
- **Capture** — file path, viewport, theme, motion setting, and what is visible in which region
  (`84-visual-check.md` produces these).
- **Tool** — the tool, its rule id, target selector and impact (axe, Lighthouse, Stylelint; `82`).
- **Not proof**: "looks like", a restated rule, the same pattern on another screen, a guessed
  runtime value, a library default you did not confirm is in use.

## 3. Provable from code vs needs a render

| Provable from code | Needs a render |
|---|---|
| Missing label, `alt`, accessible name, `lang`; heading order; landmarks | Contrast over images, gradients, translucent or stacked layers |
| `outline: none` with no replacement focus style | Focus hidden by sticky headers or overlays (WCAG 2.4.11) |
| `tabindex` > 0, div-buttons, ARIA role misuse | Reflow at 320 px and text at 200 % |
| Raw hex / off-scale values where tokens exist | Layout shift between states, font swap |
| No empty / error / no-results branch in the template | Perceived hierarchy, density, overlap, truncation |
| No `prefers-reduced-motion` block; animated layout properties | Still-frame test of an animated hero; dark mode as rendered |
| Unsized images; inputs under 16 px on mobile | Anything that depends on content length or data |

A needs-render finding without a capture is never reported as supported. It goes to the
"needs a render" list with the exact capture to take (`84-visual-check.md`). When an
accessibility check sits there, it stays listed until a capture settles it.

## 4. Falsification pass

Before ranking, reopen the source at each cited line and try to prove the finding wrong:

1. **Reached?** Dead code, a branch never rendered, a rule overridden later in the cascade, a
   utility class or a later stylesheet that wins.
2. **Supplied elsewhere?** A parent renders the loading state; the component library adds the
   name or the focus ring; a wrapper sets `lang`.
3. **Justified?** The brief asks for it (a low-VARIANCE centered hero is allowed by `81`).
4. **Same root cause?** Merge findings that one fix resolves.
5. **Right priority?** Re-check against §5 with the proof in hand.

Outcome per finding: kept, downgraded, merged, or withdrawn with a one-line reason. List withdrawn
findings at the end so the reader sees the pass ran. An accessibility finding is withdrawn only
with the disproof cited (the quote or capture that shows the rule is met).

## 5. Priority

| P | Meaning | Typical cases |
|---|---|---|
| **P0** | Blocks a user or blocks delivery | WCAG 2.2 A/AA failure on a primary path; broken flow; content lost in a redesign; dark pattern in consent, billing or cancel |
| **P1** | Degrades the main job | Missing state; primary action not identifiable; A/AA failure off the primary path; layout shift on main content |
| **P2** | System drift | Raw values where tokens exist; off-scale spacing; an unjustified `81` tell |
| **P3** | Polish | Alignment nits, copy tone, minor rhythm |

An A/AA failure is never below P1. No top-N cut ever applies to accessibility findings: list
them all.

## 6. No supported finding

If nothing survives the falsification pass, write `no supported finding` (for a dimension, or
for the whole review). Do not fill the report with P3s to look thorough; say what was checked.
