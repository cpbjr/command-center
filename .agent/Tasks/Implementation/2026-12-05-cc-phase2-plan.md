# Command Center v2, phase 2 plan

Date: 2026-12-05. Owner: Oscar. Implements the locked outcome in `Bob/Coding/2026-12-05-command-center-v2-outcome.md`.
Recipe: Designer, 2026-12-05 (`.agent/Knowledge/cc-phase2-recipe.md` once approved).
Base: `origin/main` after #23. Branch `feature/cc-phase2`, worktree `/home/wpauser/src/command-center-p2`.

## What is already true (checked live, 2026-12-05 11:00)
- `wpa.dashboard_widget_catalog` has no tab column. Tabs are a code-side map, so no migration.
- `wpa.wpa_contracts` has no CHECK on `service_tier`. Free text. The two rows are `Lazy Ranking` (active, 0.00) and `Quick Win` (churned, 0.00). Retiring tiers is app constants plus display, no constraint to drop.
- `wpa.wpa_tasks` and `wpa.wpa_businesses` have no summary column. `wpa.wpa_activity` has `summary` already.
- `wpa.wpa_activity.scheduled_for` is empty on all 262 rows. There is no next-call date anywhere, so the call list cannot read one. See the rule below.
- `books.invoices` is empty. The gate is therefore 0 of 1 today, and the gate must read from a paid invoice, not a contract.
- Open tasks: 25 todo (5 due today, 3 overdue), 8 review overdue, 3 blocked, 2 in progress.
- Leads with a phone: 2,264 of 2,284 in lead-like stages.

## Call list rule (tested against live data)
A lead is callable when:
1. `lifecycle_stage` is `lead` or `new_prospect`,
2. `phone` is not blank,
3. no `wpa_activity` row for it in the last 14 days.

Order: never touched first, then oldest last touch, then oldest `created_at`. Take 3. The reason line is built from the same numbers: "never contacted, added 282 days ago" or "last touch Mar 9, 271 days ago".
Today that yields Ascend Dental (never, 282d), Native Landscape Services (271d), Zora Neurospa (261d).
No new column. When Christopher later schedules calls, `scheduled_for` becomes the first source and this rule fills the rest.

## Gate rule
Paying clients = distinct `books.invoices.client_id` where `payment_transaction_id is not null`. Read with `count: 'exact'`, `head: true`. Signed contract does not count.
When `books.can_read()` is false, the strip still shows 0 of 1 and does not leak a money read.
Days left = `daysBetweenDateOnly('2027-03-31')`, the helper shipped in #23. After the flip, the strip reads "Gate met" and the client count.

## Cards
Three Cody cards, one Ricky review each, one PR per card, stacked.

### P1: tabs, gate strip, Today tab (no migration)
- A tab bar on `/dashboard` with Today, Sales, Finances. State in the URL (`?tab=`), Today by default, reload keeps the tab.
- `GateStrip` above the tabs on all three, shared. Two figures, days left and paying clients, per the gate rule.
- Today tab, two blocks and nothing else: the call list (call rule above, three rows, phone as a `tel:` link, reason line) and open tasks due today or overdue, one line each, dated.
- Sales and Finances render the existing widgets grouped by a new code-side map `widgetTab(key)` in `src/lib/widgets.ts`. No catalog change, no saved-layout change: `buildLayout` stays as it is and each tab renders its subset. A saved layout keeps its order inside its tab.
- Every count on the new surfaces uses `Prefer: count=exact` (or `head: true`). No `.length` on a capped select.
- Tests: `src/lib/widgets.test.ts` for the map, `src/lib/gate.test.ts` for days left and the paying count rule, `src/lib/call-list.test.ts` for the picker and the reason text. Component tests as the repo allows.

### P2: summary field, sheets, cron (migration applied)
- Migration `20261205175934_summary_and_outcome.sql` (live, applied 2026-12-05; stamped version `20261205175934`): `summary text` on `wpa.wpa_tasks` and `wpa.wpa_businesses`, `outcome text` on `wpa.wpa_activity`. Additive, no backfill inside the migration, no policy change.
- Backfill scope: worked companies only (`lifecycle_stage` in `new_prospect`, `lead`, `client`, `relationship_ended`, about 30 rows) and every task without a summary (about 130). The 2,245 `identified` rows are a raw dump with nothing to summarize and are skipped on purpose.
- Task and company sheets show the summary as the only body text. Standing notes, description and events sit behind one toggle labelled per the recipe. Phone width: no sideways scroll at 360px.
- Bob's cron `wpa-auto-closeout` (id `69cc0acdd486`): summary step above the day-closed guard, schedule `30 22 * * 0-6`. Bob owns that change; the card asks for it and does not edit the cron.
- The backfill runs on the flash model, once, in batches, writing only `summary`.


### P3: tiers and the Sales numbers (no migration)
- `ServiceTier` in `use-contracts.ts` and the options in `ConvertToClientDialog.tsx` become: Ring Pine 200, Ring Pine Plus 350, Website 76, GBP/hosting 65 to 260, TurfSheet 99. Old values render as stored text with "(retired)" and are never offered again. No data rewrite: the two existing rows keep their text and their 0.00.
- Sales tab numbers from existing data: calls per day against 3, the under-10-a-week line, the two stop rules (60 touches with no conversation, 15 conversations with no close), and an open-deals table with days in stage and next action. Stage history already exists in `wpa_activity` (`stage_change`). Every count uses `count=exact`.

## Out of scope
Hours tracking, delivery and retention metrics, upsell, client health, CAC, meeting show rate (needs the outcome field filled over time), setup vs recurring revenue (no setup-fee field).

## Done when
Each card: named tests pass, `npm run build` green, lint not worse than the 23-problem baseline and none in new files, Ricky PASS on a different model, live bundle on `dashboard.whitepineagency.com` carries a string the card added, and Oscar has opened the tab at 360px and 1280px on a throwaway login.
