# 52 — Evidence-based review (proof, counter-check, priority)

How `design-review` turns a suspicion into a finding it can defend. A finding is a claim about
*this* screen; it needs a rule, proof that the rule applies here, and one fix. Anything less is a
note, and notes do not ship in the report. Grounding: W3C ACT Rules Format (a rule has an
applicability and an expectation) and EARL outcomes (passed, failed, inapplicable, cantTell,
untested) — see `docs/sources.md`.

## 1. The finding record

Used by every review and by the visual check (`84`).

| Field | Content |
|---|---|
| `id` | `F1`, `F2`… stable within the report |
| `rule` | The id on the reference line: `<!-- id: AD-… -->` in `81` (e.g. `AD-MOTION-SCROLL-HIJACK`), `<!-- id: PF-… -->` in `80`. A module without ids: `<module>:<slug>` (`35:no-results`, `84:still-frame`). Add the WCAG SC when one applies (`WCAG 2.5.8`). |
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

| Provable from code | Needs a render (`84` check that settles it) |
|---|---|
| Missing label, `alt`, accessible name, `lang`; heading order; landmarks | Contrast over images, gradients, translucent layers (captures) |
| `outline: none` with no replacement focus style | Focus hidden by sticky UI, WCAG 2.4.11 (focus walk) |
| `tabindex` > 0, div-buttons, ARIA role misuse | Reflow at 320 px, text at 200 % (reflow, zoom) |
| Raw hex / off-scale values where tokens exist | Layout shift, font swap (CLS) |
| No empty / error / no-results branch in the template | Hierarchy, density, overlap, truncation (grid) |
| No `prefers-reduced-motion` block; animated layout properties | Animated hero at rest; dark mode as rendered (still frame) |
| Unsized images; inputs under 16 px on mobile | Anything that depends on content length or data |

A needs-render finding without a capture is never reported as supported. It goes to the
"needs a render" list with the `84` check to run. An accessibility item stays on that list until
a capture settles it.

## 4. Counter-check

A finding is only as good as the strongest case against it. Before ranking, the reviewer
switches sides and goes looking for the evidence that would clear each one:

| Ask | It clears or changes the finding when |
|---|---|
| Does this code run? | the branch never renders, or a later rule in the cascade wins |
| Is it handled one level up? | a parent, wrapper or library supplies the state, name, ring or `lang` |
| Did the brief ask for it? | the dials or the brief justify it (`81` allows a centered hero at low VARIANCE) |
| Is it the same cause as another? | one fix resolves both: merge them |
| Is the priority honest? | the proof in hand fits another row of §5 |

Each finding ends as kept, downgraded, merged or withdrawn, with one line saying why. The report
lists the withdrawn ones, so the reader sees the check ran. An accessibility finding leaves only
with the counter-proof quoted (the code or capture that shows the rule is met).

## 5. Priority (the one scale; `51` and `84` use it)

The primary path is the screen's main job: the first screen, the primary action and the steps it
leads to (sign-in, checkout, the form being submitted).

| P | Meaning | Typical cases |
|---|---|---|
| **P0** | Blocks a user or blocks delivery | WCAG 2.2 A/AA failure on the primary path (incl. hero text hidden at rest, contrast, h-scroll at 320, focus hidden); broken flow; console error that breaks a feature; content lost in a redesign; dark pattern in consent, billing or cancel |
| **P1** | Degrades the main job | A/AA failure off the primary path; missing state; primary action not identifiable; CLS > 0.1 on main content; dark or reduced-motion variant broken |
| **P2** | System drift | Unjustified `81` tell; raw values where tokens exist; off-scale spacing; console error with no visible effect |
| **P3** | Polish | Alignment nits, copy tone, minor rhythm |

An A/AA failure is never below P1. No top-N cut ever applies to accessibility findings.

## 6. Nothing proven

If no finding survives §4, the report says `nothing proven` for that dimension or for the whole
review, followed by the list of what was checked. Padding the report with P3s to look busy is
itself a defect.
