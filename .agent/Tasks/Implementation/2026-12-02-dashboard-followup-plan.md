# Dashboard follow-up work order (2026-12-02)

Source of truth: `/srv/obsidian/Bob/WPA-Work/ops/2026-12-02-dashboard-work-order-oscar.md`.
Christopher approved via Bob. Approved order: 7, 1, 4, 2, 3, 5. Item 6 is zero work.

## Checkout

`/home/wpauser/src/command-center`. Branch `feature/dashboard-followup` off `main` (8ecba87).
No commit, no push, no deploy until the loop closes.

## Test commands (run from repo root)

- App: `npm run test` (vitest run)
- DB: `npm run test:db` (Docker Postgres, `scripts/test-dashboard-db.sh`)

Red first per item where a test can catch it. `test-dashboard-db.sh` loads each migration
by filename, so a new migration file must be added to that script's list too.

## Items, in order

### 7. BUG FIRST — meetings do not count as touches

- Facts: type check allows `meeting` and `appointment`
  (`20261202120000_dashboard_schema.sql:18`). Live data holds 8 rows of type `meeting`,
  0 of `appointment`. `wpa.f_weekly_outreach` filters
  `type in ('call','email','text','appointment')` (`20261202180000_d3a_outreach_widgets.sql:54`).
  `wpa.f_appointments` filters `type = 'appointment'` (`:135`).
- Fix in ONE new migration. Do NOT change the schema type check: `src/components/shared/ActivityFeed.tsx:15`
  includes `appointment` in ACTIVITY_TYPES and sets `scheduled_for` when type is `appointment`, and
  `src/hooks/use-activity.ts:14` writes `appointment` through `append_activity`. A check constraint
  allowing only `meeting` turns that form into a 23514 error on every appointment. Leave the
  constraint alone.
- Count BOTH names in the two functions: `wpa.f_weekly_outreach` filters
  `type in ('call','email','text','meeting','appointment')`; `wpa.f_appointments` filters
  `type in ('meeting','appointment')`.
- Migration comment: two names exist today because the CRM activity form writes `appointment`
  and older rows use `meeting`, so both must count. Normalizing the form to one name is a
  separate job.
- Red first: a DB test that inserts one `meeting` AND one `appointment` and asserts
  `f_weekly_outreach.total_touches` and `f_appointments` count both. It must fail on current code.

### 1. Weekly Outlook becomes the calls card

- Same migration (or a second in the same chain): add `calls int` to `wpa.f_weekly_outreach`
  return table, counting `type = 'call'` per Denver Monday week. Keep every existing column.
- Insert a `wpa.dashboard_targets` row: key `weekly_calls`, value 15.
- `src/lib/outreach-widgets.ts`: add `WEEKLY_CALLS_TARGET_KEY = 'weekly_calls'` beside the
  other two keys.
- `src/components/dashboard/WeeklyOutreachWidget.tsx`: headline is THIS WEEK'S CALLS against
  PACE TO DATE. Pace to date = weekdays elapsed in the current Denver week x 3. On Wednesday
  night that reads 4 of 9, not 4 of 15. Christopher chose pace to date.
- Keep the nine-week table underneath. Label the headline plainly, e.g. "4 calls, 9 due by today".

### 4. Review Inbox gets approve, deny, note

- `src/components/dashboard/ReviewInboxWidget.tsx`. A row opens the task detail (item 2), plus:
  - Approve: `useUpdateTask` `status: 'done'` (hook already stamps `completed_at`), then
    `useAddTaskEvent` `actor: 'human'`, `kind: 'comment'`, body "Approved."
  - Deny: `useUpdateTask` `status: 'todo'` and `assigned_to: 'bob'`, then event body
    "Sent back: " + the note. A note is REQUIRED to deny. Block deny without a note.
  - Note: `useAddTaskEvent` only. No status change.
- Notes go to `wpa_task_events`, NEVER `wpa_tasks.notes`. Both hooks already exist
  (`useUpdateTask`, `useAddTaskEvent`). No migration, no new policy.

### 2. Task row on Today card opens TaskDetail in a sheet

- `src/components/dashboard/TodayTasksWidget.tsx` rows get a click that opens
  `src/components/tasks/TaskDetail.tsx` read-only, in a sheet on `/dashboard`, the way
  `src/pages/TasksPage.tsx` already opens it. No route, no URL change, no forked component.

### 3. WidgetCard controls become icons

- `src/components/dashboard/WidgetCard.tsx` lines 122-147: replace the four text buttons
  (Move up/down, Hide, Remove) with icon buttons in the title row, top right, beside the
  drag handle. Words move into `aria-label` and `title`. No visible labels.
- Do NOT break the dnd-kit drag handle (`registerHandle` activator).
- `WidgetBoard.test.tsx` queries by text labels. Switch to the accessible name (`getByRole`
  with `name`).

### 5. Cards contain their own content

- `WidgetCard.tsx` article gets `min-w-0` and `overflow-hidden`. Wrap the body so it cannot
  exceed the card. Drop `whitespace-nowrap` from date cells; let text wrap or truncate.

### 6. Bob activity card

- Zero work. Do not touch `BobActivityWidget.tsx`.

## Hard stops

- No commit, no push, no deploy, no migration applied to live.
- No secrets in the repo. No new paid spend.
- Nothing outside items 1-5 and 7 gets redesigned.

## Done when

- Red run pasted per item where a test exists, then green.
- Both `npm run test` and `npm run test:db` pass, plus a live dashboard preview opened by
  Oscar at the end (not part of Cody's run).
- Handoff lists files changed, commands, results, and what was not tested.