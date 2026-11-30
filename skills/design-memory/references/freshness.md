# Freshness — is the memory still true?

A stale DESIGN.md is worse than none: it makes an agent rebuild a palette the team abandoned.
Run this check at step 0, every time, before trusting either file. It takes a few commands and
works in any shell that has git.

## DESIGN.md (repository mode)

Read `Basis` and `Watched sources` from the `## Evidence` section, then:

1. **Basis reachable?** `git cat-file -e <basis>^{commit}`. Unknown commit (rebase, other repo,
   shallow clone) → **unverified**; continue with step 3 only.
2. **Sources changed since?** `git log --oneline <basis>..HEAD -- <watched sources>`. Nothing →
   **fresh** unless step 3 or 4 says otherwise. Commits listed → read
   `git diff <basis>..HEAD -- <watched sources>` and name the tokens whose lines moved.
3. **Spot check.** Pick up to 6 header tokens: `primary`, `text`, `surface`, the body
   typography, plus two others. Is the value still declared at the ledger's source location?
   One mismatch → **stale** (name the token).
4. **New token sources?** Look for token files or theme blocks not in Watched sources
   (`git ls-files` for `*.tokens.json`, `tokens.*`, `theme.*`, files containing `@theme` or a
   large `:root` block). Found → **stale: partial** (the new source is undocumented).

Stale on a few tokens → keep the rest, list the stale ones, offer a refresh. Stale on the
primary, text or surface colors, or the body type → treat the whole header as stale.

## DESIGN.md (reconstructed from a URL)

No commit to compare. **Fresh** for 90 days from the basis date; after that, **unverified**
until `scripts/extract-url.mjs` re-runs on the same URLs and the promoted values match. When the
repository becomes available, rebuild in repository mode: code beats observation.

## DESIGN.md (decided from a moodboard)

No code to compare yet: **fresh** while no commit touches styles. Once the build has begun, run
the repository checks above with the build commits as sources; a token the code does not use
the way the file says is **stale**, and the refresh switches the file to repository mode.

## PRODUCT.md

- **Last confirmed** older than 180 days → **unverified**: show the Who, Jobs and Constraints in
  three lines and ask whether they still hold.
- The brief contradicts it (new audience, market, platform, legal driver) → **stale** on that
  section; ask which one holds.
- Surfaces table lists a route that no longer exists, or misses a route the router declares →
  **stale: surfaces** (it feeds the redesign inventory, so it must match).

## No git

Check steps 3 and 4 by reading the files; label the result **unverified** unless the spot check
covers every header color and the body type.

## Reporting

One line before any work, then the details only if something is not fresh:

```text
Memory: DESIGN.md stale (colors.primary moved in 2 commits since 3f2a9c1; 20/22 tokens confirmed)
        PRODUCT.md fresh (confirmed 2026-10-02)
```

A refresh keeps confirmed rows, rewrites moved ones with the new source, adds new candidates
by the promotion rules (`evidence.md`), moves dead tokens to "Not promoted", and updates Basis.
