# PRODUCT.md — who, what, constraints

PRODUCT.md holds the facts a designer needs before the first pixel, so no agent re-asks them.
Short is better: one screen. Every line carries a tag: **(stated)** = said by the user or a
written document, **(inferred: <where>)** = deduced from code or site, **(to confirm)** =
guess waiting for the user. An inferred line becomes stated only when the user confirms it.

## Template

```markdown
# PRODUCT.md — Harbor Console

Last confirmed: 2026-11-30 (stated by the product owner in session)

## In one line
Operations console where port planners assign berths and track vessel delays. (stated)

## Who
| Audience | Context of use | Expertise | Devices and input | Share |
|---|---|---|---|---|
| Berth planners | control room, 8-hour shifts, many screens | expert, daily use | desktop, keyboard first | most (stated) |
| Shipping agents | on the move, checks status | occasional | phone | some (to confirm) |

## Jobs
1. Assign a berth to an arriving vessel in under a minute. Success: no double booking. (stated)
2. See which vessels are late and why. (inferred: routes /delays, /alerts)

## Design read
Dashboard and tables for berth planners, aesthetic family dense-utilitarian, primary job
"assign without conflict". Dials: VARIANCE 3 · MOTION 2 · DENSITY 8. (stated)

## Surfaces
| Surface | Route or URL | Primary job | Content inventory |
|---|---|---|---|
| Berth plan | /plan | assign berths | docs/design/inventory-plan.md |
| Delays | /delays | spot late vessels | (none yet) |

## Constraints
- Accessibility: WCAG 2.2 AA; public-sector client. (stated)
- Languages: French, English; no RTL. (stated)
- Brand: logo and primary colour fixed by the port authority. (stated)
- Stack: server-rendered templates + htmx; no SPA framework. (inferred: package.json, templates/)
- Browsers and devices: control-room PCs on an evergreen browser. (to confirm)
- Performance: LCP <= 2.5 s on the office network. (to confirm)
- Legal and data: no personal data shown beyond agent company names. (stated)

## Voice
Plain, operational, no marketing tone; times in 24 h local port time. (stated)

## Non-goals
Not a public site; no marketing pages. (stated)

## Open questions
- Is the shipping-agent phone view in scope this year?
```

## Rules

- Never invent an audience, a metric or a legal driver. Unknown → **Open questions**.
- Describe roles, not real people: no names, e-mails or customer data.
- The **Design read** line uses the format of `../../design/references/00-brief-read.md`; it
  replaces the guessed defaults at step 0 until the brief says otherwise.
- The **Surfaces** table is the skeleton of the redesign content inventory: one inventory
  section per surface, and the closed inventory is linked back in the last column.
- When a brief contradicts PRODUCT.md (new audience, new market, new platform), flag it at step
  0 and ask which one holds. Do not silently overwrite either.
- Update **Last confirmed** only when the user (or a document) confirms the content, not when an
  agent merely rewrites it.
