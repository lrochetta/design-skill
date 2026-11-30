# 53 — Fix hand-off plan (a work order)

Written by `design-review` (or `redesign`) after the counter-check (`52` §4), for the findings
the user chose to fix. The executor is another agent that has never seen the review: it has the
repository and this order, nothing else. A field you cannot fill means the order is not ready.

## Principles

- **Pinned.** The order names its base commit. If a file in scope moved since, the executor
  halts instead of adapting.
- **Self-carrying.** Quotes and `path:line` are copied into the order; "see the review" is not
  evidence.
- **No new design.** Fixes reuse existing tokens by name. A fix that needs a new token, a new
  component or a visual choice goes back to the reviewer, not to the executor.
- **Protected things are scope too.** The do-not-touch list binds as hard as the edits.
- **Remote validation.** Checks run where the project runs its tests (CI or its test host, in a
  container), never on the reviewer's machine.

## Template

```markdown
# Work order — <screen or feature> — <YYYY-MM-DD>

| Pinned to | <repo> @ <branch>, commit <full SHA> |
|---|---|
| May edit | <path>, <path> (nothing else) |
| Must not change | content: <figures, labels, actions, states from the inventory> · structure: <URLs, heading text, ids/classes used by tests, analytics, anchors> · behaviour: <keyboard paths, focus order, reduced-motion variant, what already passes> |

## Step 0 — confirm the ground
`git rev-parse HEAD` equals the pinned SHA, or `git diff <SHA> -- <May edit paths>` is empty.

## Step 1 — edits, in this order
| # | P | Rule id | At | Evidence (quoted) | Edit | Tokens used | Done when |
|---|---|---|---|---|---|---|---|
| F<n> | P<0-3> | <AD-… / PF-… / module:slug> | <path:line> | `<exact text at SHA>` or capture <file, viewport, region> | <replace X with Y> | <--token> | <grep empty / axe rule passes / recapture shows Z> |

## Step 2 — prove it
- Run: <one command, e.g. docker run --rm --user "$(id -u):$(id -g)" -v "$PWD":/w -w /w <image> npm test -- <spec>>
- Accessibility: <axe on <urls>, tags wcag2a/aa, wcag21aa, wcag22aa: zero serious/critical>
- Render: <84 captures and checks to rerun: viewports, theme, reduced motion, focus/reflow/zoom>
- Finished when every "Done when" cell holds, nothing new is flagged, the "Must not change" row is intact.

## Halt and hand back if
- Step 0 fails, or a quoted text is not at its `path:line`.
- An edit needs a new token, component or design decision.
- An edit would reach a file outside "May edit" or an item in "Must not change".
- The same edit fails Step 2 twice, or an accessibility check gets worse.

## Return note
Commit SHA · each F<n>: done, or halted + why · Step 2 output (summary and exit code).
```

## Framework notes

The order is stack-neutral: the "At" cell names the file the stack actually renders from (a React
or Vue component, a Svelte file, a PHP or Jinja template, an htmx partial, plain HTML). For
server templates, quote the template, not the rendered HTML.
