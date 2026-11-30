# 53 — Fix hand-off plan

A plan another agent can execute cold: no access to the review conversation, only this plan and
the repository. Written by `design-review` (or `redesign`) after the falsification pass, for the
findings the user chose to fix. If a field cannot be filled, the plan is not ready.

## Rules

- One plan per base commit. The executor checks the base first; a moved base on a touched file
  is a stop.
- Evidence travels with the plan: copy the quote and `path:line`, never "see review".
- Reuse existing tokens by name. A fix that needs a new token or a new visual decision is not an
  executor task: it is a stop.
- The keep-list is as binding as the fix list.
- Validation runs where the project runs its tests (its CI or remote test host, in a container),
  not on the reviewer's machine.

## Template

```markdown
# Fix plan — <screen or feature> — <date>

## Base
- Repository / branch: <repo> / <branch>
- Base commit: <full SHA>   (executor: `git rev-parse HEAD` must match, or no touched file may differ)
- Files in scope: <path>, <path>   (nothing outside this list changes)

## Fixes (priority order)
### F<n> [P<0-3>] <rule id> — <path:line>
- Evidence: `<exact quote at base commit>` | capture <file, viewport, region> | <tool rule + selector>
- Why it applies: <one line>
- Change: <exact edit: replace X with Y; markup, CSS, or copy>
- Tokens reused: <--token-name, --token-name>   (no new raw values)
- Verify: <grep that must return nothing | axe rule that must pass | capture to retake>

## Keep-list (must not change)
- Content: <figures, labels, actions, states listed in the screen inventory>
- Structure: <URLs, heading text, ids/classes used by tests, analytics or anchors>
- Behaviour: <keyboard paths, focus order, reduced-motion variant, things that already pass>

## Validation
- Command: <one command, e.g. docker run --rm -v "$PWD":/w -w /w <image> npm test -- <spec>>
- Accessibility: <axe on <urls>, tags wcag2a/aa, wcag21aa, wcag22aa: zero serious/critical>
- Render: <captures per 84-visual-check: viewports, theme, reduced motion>
- Done when: every Verify line passes, no new violation, the keep-list is intact.

## Stop conditions (stop, change nothing more, report)
- Base commit mismatch on a file in scope.
- A quoted line is not found where the plan says.
- A fix needs a new token, a new component or a design choice.
- A change would touch a file outside scope or an item on the keep-list.
- Validation fails twice for the same fix, or an accessibility check regresses.

## Report back
- Commit SHA, per-fix status (done / stopped + reason), validation output (summary + exit code).
```

## Framework notes

The plan is stack-neutral: the "Change" line names the file the stack actually renders from
(a React or Vue component, a Svelte file, a PHP or Jinja template, an htmx partial, plain HTML).
For server templates, quote the template, not the rendered HTML.
