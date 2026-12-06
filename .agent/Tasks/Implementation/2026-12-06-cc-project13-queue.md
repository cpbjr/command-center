# Command Center project 13 queue — five items (2026-12-06)

Source: Bob relayed Christopher's "do these now" for project 13 (Improve Command Center).
Order is the order he gave. Repo `/home/wpauser/src/command-center`.

Base: `origin/main` at `2b632a6`. Baseline `npx vitest run` → 58 files / 564 tests pass.

## Status of each item before any card

| # | Item | State today |
|---|---|---|
| 256 | Audit card never learns a background audit finished | NOT fixed. `useBusinessAudit` has no interval; pending and missing look the same. |
| 251 | OverdueInvoicesWidget due dates a day early | NOT fixed. `OverdueInvoicesWidget.tsx:58` still calls `formatDate(row.due_date)`. |
| 253 | Timezone between CC and user | ALREADY SHIPPED as `1ecfb28` (PR #38). `localIsoDate()` with an America/Denver test, applied to the new-task default and Mark Complete. |
| 252 | Give each Project a UID | NOT built. Projects carry a numeric id only; no visible code. |
| 259 | Show every business's GBP on its card | PARTIAL. The GBP columns already exist; the drawer renders a category chip, maps link and stars but has no missing state, and the list card carries no GBP link. |

Item 253 needs no card. Evidence is in the table above and was re-read from the commit.

## Outcome, 2026-12-06 (filled in as each item closed)

| # | Shipped as | Evidence |
|---|---|---|
| 256 | `fe8269f` (PR #43) three states, `b04de90` (PR #44) poll scoped to the open drawer | Superior Gutter drawer shows `Score 5`; Sarah's Bagel Cafe Meridian shows `In progress` with no button; Bork Roofing shows `No audit yet` + Run Audit. Poll fires once per 15s while pending, **0 fetches in 45s after close** (was 4 in 60s). |
| 251 | **Not shipped — does not reproduce** | `OverdueInvoicesWidget.tsx:58` uses `money-widgets.formatDate`, which formats date-only values in UTC. Probe under `TZ=America/Denver`: `'2026-12-06'`, `'2026-12-06T00:00:00Z'` and `'2026-12-06T23:00:00Z'` all print `Dec 6, 2026`. `books.invoices.due_date` is a `date`, and the live table holds 0 invoices. Needs the invoice number or a screenshot. |
| 253 | Already shipped before the queue arrived, as `1ecfb28` (PR #38) | Re-read from the commit: `localIsoDate()` plus an America/Denver late-evening test. |
| 252 | `9a526fc` (PR #45) | `src/lib/project-code.ts` `projectCode()`; project 13 card and header both read `P13 · Improve Command Center`, list shows `P15, P11, P9, P14, P16, P13`. 62 files / 582 tests. |
| 259 | `f6c8507` (PR #46) | `src/lib/gbp.ts`; Superior Gutter drawer block `service / Services / 4.9 stars (1,206 reviews) / Open in Google Maps`; Just Brakes Plus card `No GBP` and drawer `No Google Business Profile on file`; 320px card 288px wide, 0 overflow. 65 files / 599 tests. |

Test baseline moved 58 / 564 → 65 / 599 across the queue.

Open, not built:
- The scheduled GBP refresh job named in task 259's notes. Own card, needs a decision on where it runs.
- `LeadTable.getCategory` still falls back to `search_query`, so the leads table's category column can
  show a discovery term as a category. Same lie as the card had; the table was hard-stopped in card 4.
- Item 251 needs one fact from Christopher: the invoice number or a screenshot of the wrong day.

## Item 256 — audit three states (card 1, Medium)

Root cause is in the task notes and re-verified in the code: `src/hooks/use-businesses.ts:202-221`
returns the newest `wpa_audits` row with no `refetchInterval`, and the only invalidation is the
request-audit mutation at the moment the stub is written. The stub is
`pitch_summary: "MANUAL_AUDIT_REQUESTED - <ts>"` with `score` null (`use-businesses.ts:415`), and
`LeadDetail.tsx:425-450` renders any truthy audit as a finished audit, so a pending stub shows
`Score N/A` and a scored row that lands later is never fetched.

Three states, per Christopher:
- no row → "No audit yet" + the Run audit control
- pending (`pitch_summary` starts with `MANUAL_AUDIT_` and `score` is null) → "In progress", no second
  Run audit control, refetch every 15s until it stops being pending
- complete → the real score. A zero prints only when the audit truly scored zero.

Planned shape: a pure helper in `src/lib/audit.ts` (`auditState(row)` → `none | pending | complete`,
`isPendingAudit(row)`) so the branch is asserted directly, plus the hook interval and the render.

Done-when: opening business `edf67c28-c095-4774-a49c-bcb0e48637f2` (Superior Gutter and Roofing)
in the drawer shows the real audit score, 5 of 5, not 0 and not N/A. Audit #935 exists with score 5.

## Item 251 — OverdueInvoicesWidget (card 2, Qwen)

One call site: import `formatDateOnly` from `@/lib/format` and use it at
`OverdueInvoicesWidget.tsx:58`. Timestamps keep `formatDate`. A `date` column never goes through
`new Date(value)`.

Done-when: a widget test renders a `due_date` of `2026-12-06` and asserts the printed day is the 6th
in America/Denver, and the whole suite stays green.

## Item 252 — project UID (card 3, Qwen)

Christopher decided: a short human code like `P13` on the project card. Projects keep their numeric
id; the code is display only, derived from it. No column, no migration, and no code on businesses or
tasks.

Surfaces: `src/components/projects/ProjectCard.tsx` and the `ProjectDetail.tsx` header, through one
helper so the name is one name. Task pickers keep showing the project name; the code rides beside it.

Done-when: project 13 renders `P13` on its card and in its detail header.

## Item 259 — GBP on the business card (card 4, Qwen)

The columns already exist on `wpa_businesses`: `google_maps_uri`, `gbp_primary_type`,
`gbp_categories`, `rating`, `user_rating_count`. No migration.

Live corpus, read 2026-12-06: 2,286 businesses; rating present on 2,068; `google_maps_uri` present
on 2,285 but at least one row carries `''`, and `gbp_primary_type` is `''` on real rows. So the
missing state must treat empty string as missing, not only null.

Scope: the business detail drawer gets a GBP block (primary type, categories, rating and review
count, a clickable Maps link) and prints "No Google Business Profile on file" when rating is absent.
`LeadCard` gains the primary type beside the rating and a quiet "No GBP" marker when there is none.
`LeadCard` is a `<button>`, so it takes no nested anchor: the clickable Maps link stays in the drawer.

Not in this card: the scheduled GBP refresh job named in the task notes. The columns are populated
today and Mary fills new rows by hand; a refresh job is its own card and needs a decision on where it
runs. Flagged, not built.

Done-when: a business with GBP shows type, category, rating, review count and a working Maps link;
a business without shows the explicit no-GBP line; both in the drawer and the card.

## Tests and checks for every card

`npx vitest run` (whole suite), `npm run build`, lint not above its baseline count. Each card names
its own red-first test and pastes both outputs.
