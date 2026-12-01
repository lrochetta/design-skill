---
name: design-memory
description: >
  Write and read a project's design memory: DESIGN.md (the visual system as OKLCH tokens in a
  YAML header, compatible with the open design.md format and mappable to W3C DTCG, plus an
  evidence ledger) and PRODUCT.md (who the product serves, what it must do, its constraints).
  Use when the user asks to document a design system, extract tokens from a codebase or a public
  site, "write a DESIGN.md", "remember our design", or when design, design-review or redesign
  find these files at step 0 and need to check they are still true. Reads before it trusts:
  every token has a source, a scope, a recurrence count and a confidence.
license: MIT
metadata:
  project: atelier
  version: "0.6.2"
---

# Design memory — DESIGN.md and PRODUCT.md

A design decision that lives only in a chat is lost at the next session. Atelier keeps two files
at the product root so every agent, in any CLI, starts from the same facts:

- **`DESIGN.md`** — the visual system. YAML header = tokens (normative); prose = how to apply
  them; an `## Evidence` section = where each value came from. Format: `references/design-md.md`.
- **`PRODUCT.md`** — who, what, constraints, plus the project's design read and dials.
  Format: `references/product-md.md`.

Three modes: **read** (step 0 of `design`, `design-review`, `redesign`), **write** (from code
or from a public URL), **refresh** (repair a stale file).

## Read mode — step 0 of every Atelier skill

1. Look for `DESIGN.md` and `PRODUCT.md` at the product root, then in `docs/`. In a monorepo,
   use the files of the app being worked on; never borrow a sibling app's.
2. Run the freshness check (`references/freshness.md`). Label each file **fresh**, **stale**
   (name the part) or **unverified**. Say it in one line before any work:
   `Memory: DESIGN.md fresh (basis 3f2a9c1, 22 tokens) · PRODUCT.md stale (audience changed)`.
3. **Fresh:** build with its tokens. A value the work needs and the file lacks is proposed as an
   addition (role + reason), never slipped in raw. PRODUCT.md pre-fills the design read and the
   dials (`../design/references/00-brief-read.md`); do not re-ask what it already answers.
4. **Stale:** use only the parts the check confirmed; never build on a token the code no longer
   declares. Offer a refresh.
5. **Missing:** carry on as usual, then offer once to write them. `redesign` writes DESIGN.md
   anyway: it is the "before" column of the migration.
6. **Precedence:** accessibility blockers > the user's request in this session > PRODUCT.md
   constraints > DESIGN.md > Atelier defaults and presets. A token that fails contrast
   (`../design/references/11-color.md`) is reported, not obeyed.

## Write mode — from code (repository)

Load `references/evidence.md`. Trace sources in its order, keep only what the product actually
loads, and record each candidate as **role → value → source → scope → recurrence → confidence**.
Promote by its rules, convert colors to OKLCH, then write header, prose and ledger in that order.
Write only `DESIGN.md` / `PRODUCT.md`: write mode never edits product source.

## Write mode — from a public URL

Needs a real browser, wherever the project runs code: locally with Playwright installed, in its official Docker image, in CI or on the project's test server — follow the project's own rules (AGENTS.md, CLAUDE.md) on where code may run:
`scripts/extract-url.mjs` (Playwright, official Docker image; usage in its header). It samples
up to three distinct page templates at 390 and 1440 px and promotes a value only when the
**computed style agrees with a loaded stylesheet** for that element, or when the value **recurs**
(>= 3 elements across >= 2 pages or both widths). A screenshot never establishes a value. URL
mode cannot know token names, intent or ownership: the file is marked *reconstructed* and no
value is rated above medium. Public pages only: no login, no personal data in the file.

## How the other skills use it

- **design** — tokens are the palette; PRODUCT.md gives audience, job, dials, constraints. New
  tokens are added to DESIGN.md with a ledger line before delivery (`80-preflight`, section A).
- **design-review** — a fresh DESIGN.md turns "inconsistent" into a provable drift finding
  ("uses `#3b82f6`, DESIGN.md says `{colors.primary}`"). A stale file cannot support a finding.
- **redesign** — DESIGN.md is the "before" token column; PRODUCT.md's **Surfaces** table is the
  skeleton of the content inventory (one inventory section per surface). After the redesign,
  refresh DESIGN.md (basis = redesign commit) and link the closed inventory from PRODUCT.md.

## Rules

- Record, never invent. A value seen once in a one-off style is not a token.
- One source of truth: values live in the YAML header only; prose names tokens, never restates
  or contradicts a value. If the project already keeps a DTCG file, DESIGN.md mirrors its
  semantic tier and cites it as the source.
- Role names, not appearance names (`text-muted`, not `gray-500`) — `../design/references/10-tokens.md`.
- Stated facts and inferences stay apart: anything inferred is tagged *to confirm*.
- No secrets, credentials or personal data in either file.

## Output

Read: the one-line memory status, then the normal work. Write: the files, the validation
checklist from `references/design-md.md` ticked, and the list of candidates left out with
their reason.
