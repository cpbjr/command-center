# Dashboard: acquisition, money, Today. Draggable, hide, remove, agent-readable

Base: origin/main 694d6a5. Checkout: /home/wpauser/src/command-center-dashboard, branch feature/dashboard.
Locked by Christopher (2026-12-01, 2026-12-02): build the full first version of every suggestion. Cards on the dashboard are draggable, can be shown or hidden, and can be removed from the board. For him, but the site must be accessible and usable by agents. No Sol review on any card (session preference). Everything is Kimi or Qwen.

## Findings that shape the design (read from the live project, 2026-12-02)
1. Stage is a current value only. History is 21 `stage_change` rows in `wpa_activity`, all since 2026-06-21. Movement widgets read `stage_change` rows. Earlier moves are not recoverable. Companies have `created_at` for entry into `identified`.
2. Outreach is derivable: 227 dated activity rows (call 21, email 20, text 15, meeting 8) each linked to `business_id`. "Initial touch" = a company's first call, email or text.
3. Appointments booked are not recorded. 8 `meeting` rows do not say booked or held.
4. Money is in schema `books`: 150 `owner_paid_expense` transactions Jan to Nov, $0 revenue, 0 invoices, 1 client, 0 recurring, categories empty (everything Uncategorized). `books.work_hours` exists. MRR source is `wpa_contracts.monthly_revenue` (both rows are 0 today).
5. Access shape: every `wpa` table has an `authenticated_full_access using (true)` policy, so any signed-in user (Carolina too) reads all CRM rows. `books` is member-only (only Christopher). A `wpa` function or view that reads `books` as its owner (security definer) would leak books to Carolina. Rule: books figures come only through `security_invoker` views in schema `books`, so RLS decides who sees them.
6. `wpa.mcp_api_tokens`, the CRM MCP (`mcp_crm/`, service role) and Bob's REST path already exist. Agents read through the MCP.

## Design
**One definition per figure, in SQL.** Each metric is a view or function in the database. The page and the MCP read the same one. No metric is computed twice in TypeScript and Python.
- `wpa` views (CRM): `v_stage_counts`, `v_stage_moves` (from `stage_change` rows, with from/to parsed from the summary), `v_weekly_outreach` (first touch per company, and all touches, per ISO week in Mountain Time), `v_quiet_leads` (stage lead or new_prospect, last touch over N days), `v_lead_source_perf`, `v_sales_cycle` (days from first touch to appointment and to client), `v_pipeline_value`.
- `books` views, all `security_invoker = true`: `v_pnl_monthly`, `v_cash_burn_runway`, `v_revenue_by_client`, `v_hourly_rate` (work hours vs revenue), `v_overdue_invoices`.
- MRR: `wpa.v_mrr` = sum of `monthly_revenue` of active contracts. One definition, named in the widget.
- Today widgets read `wpa_tasks` and `wpa_task_events`: overdue, due today, `review` inbox, Bob's latest activity.

**Additive schema** (one migration, nothing dropped, nothing rewritten):
- `wpa_activity.type` gains `appointment` (dated when booked; the meeting date goes in the summary or the new `scheduled_for` column).
- `wpa_activity.scheduled_for timestamptz null`.
- `wpa_businesses.est_monthly_value numeric null` (pipeline value).
- `wpa.dashboard_targets (key text primary key, value numeric)` seeded weekly_first_touches 20, weekly_appointments 3.
- `wpa.dashboard_widgets (user_id uuid, widget_key text, state text check in ('shown','hidden','removed'), position int, primary key (user_id, widget_key))`. Own-row RLS (`user_id = auth.uid()`). Hide keeps the widget in the tray. Remove takes it off the board and the tray lists it to add back.

**Widget registry.** `src/lib/widgets.ts` lists every widget: key, title, size, data source (view name), agent description. The page, the tray, and the MCP `list_widgets` read this one list. A new widget is one registry entry plus one component.

**Drag and show/hide/remove.** `@dnd-kit/core` and `@dnd-kit/sortable` (new dependencies, named and pinned). Drag handle on each card, keyboard-sortable (arrow keys), so drag also works without a mouse. Each card has Hide and Remove. A "Widgets" tray lists hidden and removed cards with Show and Add. Order and state save per user to `dashboard_widgets`. A first visit gets the default layout.

**Agent access.** Every widget has a plain-text read: the MCP tool `get_widget(key, range)` returns the same view rows as JSON and a one-line summary. `list_widgets` returns keys, titles, state. `set_widget(key, state, position)` lets an agent rearrange or hide a card for a named user only with that user's token label (scope `grok`/Bob only). The page itself is usable by an agent driving a browser: every card has a stable `data-widget` key, headings, and text values, not only chart pixels. Cards render a visible table or number first, and charts second.

## Cards (stacked, each its own branch from the previous commit)
- D0 Plan, migration SQL, harness test (throwaway postgres with auth stub, copies the existing pattern). Migration applies live only at ship, with his yes at the preview.
- D1 Widget framework: registry, board page at `/`, drag, hide, remove, tray, per-user save, two placeholder widgets. Tests: layout reducer (pure).
- D2 CRM widgets on the board: stage board, movement this week and month, quiet leads.
- D3 Outreach widgets: weekly first touches vs target, appointments booked vs target, lead source performance, sales cycle days. Includes the `appointment` activity type in the activity logger.
- D4 Money widgets: revenue, expenses, P/L, cash and runway, MRR, revenue by client, hourly rate, overdue invoices. Reads `books` views as the signed-in user.
- D5 Today widgets: overdue and due-today tasks, review inbox, Bob's latest activity.
- D6 MCP tools: `list_widgets`, `get_widget`, `set_widget` (plus the task tools from the earlier roadmap in the same card family). Python, in `mcp_crm/`.
- D7 Dark mode, then the `brief` column.

## Hard stops
No live migration before his preview. Never a security-definer function or view that reads `books`. Apply order at ship: migration first (the old client ignores new views and columns), then merge. Apply through the connector, not `db push`, and re-read `schema_migrations` for the live version.

## Done when
Open the live dashboard signed in: the board loads, a card drags, hides, is removed and added back, and the order holds after reload. Each widget's number matches a direct query. `get_widget` over the MCP returns the same figure as the card. Checked at phone width too.

---

# v2 (after Paul's review, 2026-12-02). v2 wins where it differs from the text above.

Paul found one real leak and several fixes. Oscar checked each claim.

1. **MCP and books.** The MCP runs on the service role, which skips row security, so a security_invoker view alone does not protect books there. Rule: books figures and `set_widget` through the MCP are allowed only for token label `grok` (Bob/Buddy, already full access). Label `nancy` or any other gets a refusal with an error, never zeros. The layout user is fixed on the server by env `MCP_DASHBOARD_USER_ID` (Christopher's auth uuid). It is never read from a tool argument. Test: a `nancy` token calling `get_widget` for a money widget is refused.
2. **`books.can_read()`**: a security_invoker function that is true only when the caller is a books member. The page hides money widgets when it is false, so Carolina sees no card, not $0.
3. **Stage history now.** New `wpa.wpa_stage_history (id, business_id, from_stage, to_stage, changed_at, actor)` and `wpa_businesses.stage_changed_at`. A trigger on `lifecycle_stage` updates fills both, so the UI, the MCP and Bob are all caught. Backfill the 21 `stage_change` rows once into the history table. Movement functions read only the history table. No text parsing after the backfill.
4. **Functions with arguments**, not views, where a window is needed: `wpa.f_quiet_leads(days)`, `wpa.f_weekly_outreach(from_date, to_date)` with week bounds in America/Denver inside SQL, `wpa.f_stage_moves(from_ts, to_ts)`. Plain totals stay views. All `security_invoker`.
5. **Registry once.** A table `wpa.dashboard_widget_catalog (widget_key, title, size, source, agent_description, requires_books bool)` seeded by the migration. The page and the MCP both read it. `src/lib/widgets.ts` only maps a key to a component.
6. **RLS** on the new tables: `dashboard_targets` readable by every signed-in user, writable only by Christopher's uid (hard-coded in the policy via a `wpa.is_owner()` function that reads `books.members`). `dashboard_widgets`: `user_id default auth.uid()`, `using` and `with check (user_id = auth.uid())`. `dashboard_widget_catalog` read-only for authenticated.
7. **No enum change needed.** `wpa_activity.type` is plain text. The harness proves inserting `appointment` works and that no check constraint blocks it. The migration adds `scheduled_for` only.
8. **Definitions fixed:** MRR = sum of `monthly_revenue` on contracts with status `active`. P/L is cash basis, `owner_paid_expense` counts as an expense and is also shown as "owed to Christopher". Cash = the Business Checking balance. Burn = trailing 3 months of expenses. Runway = cash / burn, shown as "No data yet" when burn is 0 or cash is not above 0 (nullif, never a divide by zero). Hourly rate = revenue / hours, "No data yet" when either is 0.
9. **Route.** The dashboard is `/dashboard`, first in the nav. `/` stays Leads until Christopher says to move it at the preview.
10. **Apply method:** the connector `APPLY_A_MIGRATION` on connector alias `wpa`, not `db push` (CLAUDE.md is stale on this). After apply, read `supabase_migrations.schema_migrations` and rename the repo files to the live versions.
11. **Dark mode and the brief column leave this plan.** Own cards later.

## Card order v2
- D0a schema, RLS, stage-history trigger, harness (throwaway postgres, auth stub, red then green).
- D1a registry map, layout reducer, persistence hook (pure tests).
- D1b board UI: dnd-kit, a real button handle labelled "Move {title}", KeyboardSensor, announcements, Move up and Move down buttons, focus rules, Undo after Remove, touch delay, reduced motion, tray.
- D2 CRM widgets: stage board, movement, quiet leads.
- D3a `appointment` in the activity logger, weekly first touches vs target, appointments vs target.
- D3b lead sources, sales cycle, pipeline value (`est_monthly_value` field in the lead form).
- D4a P/L, expenses, MRR, `can_read`.
- D4b cash and runway, revenue by client, hourly rate, overdue invoices.
- D5 Today widgets.
- D6a MCP `list_widgets`, `get_widget` with the books gate.
- D6b MCP `set_widget`, token-bound user.
- D6c MCP task tools (`update_task`, `add_task_event`, `link_task`).
- Ship: apply migration first, then merge and deploy, then prove on the live dashboard.

Test commands every card names: `npm test`, `npm run build`, `npm run lint` (baseline 19 errors, none new). MCP cards add `env -u PYTHONPATH mcp_crm/.venv/bin/python -m pytest tests/test_mcp_crm.py -q`.
