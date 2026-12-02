# Task card shows its company (project "Improve CC", task 213)

Base: origin/main 326c53e. Checkout: /home/wpauser/src/command-center (cut a worktree, never main).
Tests: `npm ci` first (node_modules missing), then `npm test`, `npm run lint`, `npm run build`. Record baseline counts before the edit.

## Locked by Christopher (2026-12-01)
- Clicking a task must show the task first, not open the edit form.
- The task view must show a link to the company the task belongs to.
- One company per task. Seminar invites = one task per company.
- A project task and a company task need not be different kinds. Same table.

## Finding: no schema change
`wpa_tasks` already has `business_id` (company) and `project_id` (project), independent of each other.
- Company task: `business_id` set. Project task: `project_id` set. Both set is allowed (seminar invite to Giesler's under the Seminar project).
- `contract_id` is redundant (a client is a business with a contract). Leave the column. Stop writing it from the form.
- Today: 46 of 101 tasks have `business_id`. The card only reads the contract path, so none show a company.

## Card 1 (UI only, Kimi review, no Sol: no money, no access rules, no migration)
1. Hook `use-tasks.ts`: select `wpa_businesses(id, name, lifecycle_stage, gbp_primary_type, website_url, phone)`; company = task.wpa_businesses ?? task.wpa_contracts.wpa_businesses.
2. TaskCard (desktop and mobile row): company chip (name, stage). Tap opens company sheet; does not open the task.
3. New TaskDetail sheet: card click opens it. Title, status, due, description, notes, task events. Company block on top: name, stage, type, rating, tap-to-dial phone, website, first contact, last 3 activity entries, other open tasks for the company, "Open company" button (reuses LeadDetail). "Edit" button opens the existing TaskForm.
4. TaskForm: replace Client + Lead pickers with one "Company" picker (writes `business_id`, `contract_id` left alone on edit). Existing tasks keep their link.
5. Same click behavior on EntityTaskList rows.

Unhappy paths with a test each: no company (block hidden, no crash); company deleted or query fails (task still opens, error line in the block); contract-only task still shows its company; phone absent; zero activity.
Out of scope: dark mode, Today page, MCP tools, any migration, Bob brief column.

## Roadmap (Christopher, 2026-12-01: start small, then all of it). No Sol on any card, session preference. Every card Kimi or Qwen.
1. Task view with company block and chip (this card, UI only).
2. Company picker in the task form (replaces Client + Lead) and the data backfill below.
3. Today page: overdue, due today, review inbox, latest Bob activity. Home route.
4. Client-acquisition dashboard: funnel counts by stage, movement over time, calls and activity, conversion. Metrics to lock with Christopher first.
5. MCP task tools for Bob: update_task, add_task_event, link_task. Retire Bob's raw REST path (Bob's skill change is his, Oscar hands him the spec).
6. Company `brief` column (additive migration) plus Bob writes it; shown in the task view.
7. Dark mode.

## Card 2 detail (data, small)
Link the open tasks that name a company but have no link: UpperKutz (201), Peppershock (214), Idaho GCSA / Lori Russell (211), plus any seminar invitees. Oscar proposes matches; Christopher confirms the three guesses before write.

## Later (not in this approval)
MCP `update_task`, `add_task_event`, `link_task` for Bob. `brief` column on companies written by Bob. Today page.

## Done when
Open the live dashboard, tap a linked task (Mon call: UpperKutz after card 2), see the task view with the company block, tap Open company and see the lead sheet. Phone width checked too.
