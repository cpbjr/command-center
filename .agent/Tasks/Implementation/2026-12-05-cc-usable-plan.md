# Command Center: usable pass (phase 1) — plan

- Date: 2026-12-05
- Source: `WPA-Work/ops/2026-12-05-dashboard-work-order-oscar.md` (Bob), outcome lock `Coding/2026-12-05-command-center-v2-outcome.md`
- Repo: `/home/wpauser/src/command-center-usable` (worktree), branch `feature/cc-usable-pass`
- Base: `origin/main` at `cc530be`, tree clean
- Approved by Christopher 2026-12-05 ("away we go") after the handoff note

## Baseline, measured on this worktree before any edit

- `npm test` → 31 files, 342 tests, all pass. The worktree needs the gitignored `.env` (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_REQUIRE_AUTH) or one test fails on "supabaseUrl is required". Copied from the main checkout, mode 600, confirmed ignored by git.
- `npm run lint` → 23 problems (20 errors, 3 warnings). New total may not exceed this.
- `npm run build` → passes.
- No migration, no schema change, no model pin.

## Done when (whole pass)

- `TZ=America/Denver npm test` exits 0 with no failed tests.
- `npm run lint` reports no more than the baseline 23 problems.
- `npm run build` exits 0.
- Preview on `http://10.0.1.16:<port>/` (worktree, signed in): task #241 shows **Dec 8, 2026**; Projects opens on Active + due/overdue; Tasks opens on due/overdue, active only; a task inside a project opens the read sheet and Edit opens the form; console shows none of the four pasted message families in a 60-second signed-in session; dashboard leads with the four questions.

## Item 1 — date-only values and overdue checks

Files: `src/lib/format.ts`; call sites named in the work order (sections "Date-only call sites", "Overdue checks to replace", "Timestamp call sites").

- Add `formatDateOnly(value: string | null | undefined): string` — parse the `YYYY-MM-DD` parts, format with `Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })`. Copy the `src/lib/money-widgets.ts` pattern. Empty or unparseable input returns `''`.
- Add `formatDateTime(value: string | Date)` — the current local-zone behaviour, moved, not changed.
- Add `isDateOnlyOverdue(value: string | null | undefined, today = new Date()): boolean` — compares the `YYYY-MM-DD` parts against the local calendar date. Never `new Date('YYYY-MM-DD')`.
- Keep `formatDate` exported and unchanged for anything else, so the diff is a split, not a rename.
- Repoint every date-only call site at `formatDateOnly`, every overdue check at `isDateOnlyOverdue`, and leave the timestamp call sites on local conversion.
- `TaskCard.tsx` keeps a private `formatDate`; replace its body with `formatDateOnly` (or import it) at lines 57-59, call sites 166 and 237.
- Existing tests that assert a visible date string for a date-only value are allowed one-line assertion edits. Grep the test tree first.

Tests: under `TZ=America/Denver` — `formatDateOnly('2026-12-05') === 'Dec 5, 2026'`; `formatDateTime('2026-12-05T02:30:00Z')` converts to Mountain; `isDateOnlyOverdue('2026-12-05')` false on 2026-12-05 and true for `2026-12-04`.

## Item 2 — opening view: due and overdue, active only

Files: `src/components/projects/ProjectList.tsx`, `src/components/tasks/TaskBoard.tsx`, `src/lib/format.ts` (or a small `src/lib/due.ts`).

- Projects: `statusFilter` starts at `'active'`. Add a `dueFilter` that starts at `'due'` and filters client-side to `due_date` not null and not after today (date-only parts). A select offers `Due & overdue` (default) and `All due dates`; the status select keeps `All statuses`.
- Tasks: `TaskBoard` gets the same `dueFilter`, default `'due'`: only tasks whose `due_date` is today or earlier, and never a `done` task. When the filter is on, the Done column is not rendered. The tasks page keeps its Board / By Client switch.
- One helper decides "due or overdue" for both screens. Tests drive the helper, not each screen's copy.

Tests: ProjectList renders an active project due today and a completed one — only the active one shows, and the status select reads Active. A project due next month is absent under `Due & overdue` and present under `All due dates`. TaskBoard: a task due yesterday shows, a task due next week does not, a done task due yesterday does not, and no Done column exists while the filter is on.

## Item 3 — open a task from inside a project

File: `src/components/projects/ProjectDetail.tsx`.

- Add `viewingTaskId: number | null` beside `taskFormOpen`.
- Resolve the task from the live `useProjectTasks` rows, the way `src/pages/TasksPage.tsx:23-25` resolves from `useTasks`.
- Render each task row as a real button (or role="button" with Enter and Space), so it is reachable without a mouse.
- Render `TaskDetail` with `task`, `open`, `onOpenChange`, `onEdit`. `onEdit` closes the sheet and opens `TaskForm` with that task, matching `TasksPage.tsx:43-47`.
- Import `TaskDetail`; `TaskForm` is already imported.

Tests: render `ProjectDetail` with one task. Click the row → the sheet shows the title, the form is not open. Click Edit → the form opens.

## Item 4 — the four console defects

Source: `WPA-Work/ops/Console Errors.md` (pasted 2026-12-05 07:49).

### 4a. Dialogs without a description
Files: `src/components/projects/ProjectForm.tsx:127`, `src/components/tasks/TaskForm.tsx:242`, `src/components/leads/ConvertToClientDialog.tsx:65`, `src/components/clients/AnalyticsWidget.tsx:425`.
Add a `DialogDescription` under each `DialogTitle` (import from `@/components/ui/dialog`) with one plain sentence about what the dialog does. No new dialogs. Test: each dialog renders its description text.

### 4b. A select that flips uncontrolled → controlled
`Select is changing from uncontrolled to controlled.` React warns when `value` is `undefined` on the first render and a string later. Native candidates: `src/components/tasks/TaskCard.tsx:176` (`value={task.status}`), `src/components/leads/LeadFilters.tsx:100`, `src/components/leads/LeadSourceField.tsx:28`. Radix candidates: `TaskForm.tsx` status/category, `ProjectForm.tsx` status. Reproduce it, name the line in the handoff, and make that value a defined string on the first render (`?? ''` or the same default the form already uses). Test: the component with the missing field renders with the select showing the fallback and logs no warning.

### 4c. Auth lock not released within 5 seconds
Cause: `@supabase/auth-js` `navigatorLock` warns when a lock is held past `lockAcquireTimeout` (5000 ms). A token refresh that stalls (the network changed) holds the auth lock, every later auth call waits 5 s and warns.
Fix: supply the client's `auth.lock` in `src/lib/supabase.ts` with a wrapper that keeps the Web Locks cross-tab behaviour and passes `-1` as the acquire timeout (`navigatorLock(name, -1, fn)`), so a slow holder is waited on instead of stolen with a warning. Keep `persistSession`, `autoRefreshToken`, the storage adapter, and the sign-in flow untouched. Do not replace the lock with a per-tab-only mutex, and do not silence console.warn anywhere.
Test: a pure module (`src/lib/auth-lock.ts`) wrapping the lock call — a slow first call completes before the second starts, a rejected first call still releases, and no timeout warning path is taken. The console proof is Oscar's at the preview.

### 4d. `ERR_NETWORK_CHANGED` burst
Cause: a Wi-Fi change fails the refresh and every in-flight dashboard read at once, and TanStack Query retries each one. Fix in `src/App.tsx` QueryClient defaults via a pure helper (`src/lib/query-retry.ts`): no retry when the error is a network/offline error (`TypeError: Failed to fetch`, `ERR_NETWORK_CHANGED` text), at most one retry for anything else. Queries resume on reconnect through TanStack's own online manager; do not add a polling loop.
Test: helper unit tests — network error → do not retry, server error → retry once, success path untouched.

## Item 5 — dashboard aimed at the four questions

File: `src/lib/widgets.ts` (`DEFAULT_LAYOUT`, its comment), `src/lib/dashboard-layout.test.ts:331-334`, `src/lib/crm-widgets.test.ts:123`.

Order the default board by Christopher's four questions, using the existing keys only:

1. `weekly_outreach` — am I making the calls (pace against 3 a day, 243 by 31 March)
2. `appointments` — am I setting appointments
3. `sales_cycle` — where am I in the cycle, conversion
4. `stage_movement` — movement between stages
5. `stage_board` — where every company sits now
6. `today_tasks`
7. `review_inbox`
8. `expenses` — money spent this month
9. `hourly_rate` — time cost
10. `pnl`
11. `mrr`
12. `cash_runway`

Tray (hidden, not removed): `quiet_leads`, `lead_sources`, `pipeline_value`, `revenue_by_client`, `overdue_invoices`, `bob_activity`. `sales_cycle` and `hourly_rate` move from the tray to the board (11 shown → 12). No new widget key, no new component, no changed title.

Counts: no new client-side count or sum over `wpa_businesses` may be added in this pass. Any count that is added or touched uses `Prefer: count=exact` (`select(..., { count: 'exact', head: true })`) or an existing `wpa.f_*` / `v_*` source. A bare select that stops at 1,000 rows is a defect.

Tests: `DEFAULT_LAYOUT` has 18 entries, 12 shown, position order matches the list above, every key exists in `WIDGET_COMPONENTS`, and the tray list is unchanged.
Saved layouts win over the default, so Christopher may need "reset layout" (or a fresh profile) to see the new order. Say so in the handoff.

## Item 6 — who-can-read report on `wpa` (Oscar's, not Cody's)

Read-only. Report of who can read each table and function in schema `wpa`: `pg_policies`, `relacl`, `has_table_privilege` / `has_function_privilege` for `anon` and `authenticated`, and the anon-exposed `security definer` functions. Report first. Change only where the report shows a hole, and that fix is its own card.
Cody does not query production and does not touch SQL.

## Preview and ship

- Serve the worktree: `.env` present and git-ignored, `npx vite --host 0.0.0.0 --port <free>` , open `http://10.0.1.16:<port>/`.
- Christopher checks: the four-question dashboard order, Projects and Tasks opening views, a project task opening its sheet, Dec 8 on task #241, and his console over a minute.
- Ship after Ricky passes, tests pass, and the preview matches: one PR from `feature/cc-usable-pass`, squash to `main`, Actions deploy, then curl the live bundle and grep a new string.
