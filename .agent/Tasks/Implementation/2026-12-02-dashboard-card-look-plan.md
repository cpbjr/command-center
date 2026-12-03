# Dashboard card look

Approved mock: `/home/wpauser/.hermes/profiles/oscar/cache/scratch/cc-calls-card-look/look.html`
Recipe: same folder, `recipe.md`
Copies: `.agent/Knowledge/2026-12-02-dashboard-card-look.html` and `.agent/Knowledge/2026-12-02-dashboard-card-look-recipe.md`

Base: `feature/dashboard-followup` at `8ecba87`, with the uncommitted follow-up already in the tree. Do not commit. Do not push. Do not revert files you did not mean to edit.

## Calls bar

`WeeklyOutreachWidget` becomes the approved bar.

- The bar fills the card body. About 220px tall, full width. Cream track. Pine fill is calls made. The track ends at the goal due by today (`callsPaceToDate`), not at 15.
- Under the bar, one line: `6 of 9 due today`. Change `callsPaceLabel` to that shape. One call still reads `1 of 9 due today`.
- Week target is one quiet label: `Week target 15`. The key is `weekly_calls`. If that row is missing, show 15. That number is locked.
- If calls exceed the pace, the fill stops at 100 percent. The line still shows the real counts.
- If pace is 0, the track is empty and the line still prints.
- No first-touch table. No pace sentence. No target paragraph.
- Title stays Weekly outreach. Icon controls stay.

## No catalog sentence

`WidgetCard.tsx` renders `agentDescription` under the title. Remove that paragraph. Leave the catalog field and the prop. Agents can still read it. `WidgetBoard.test.tsx` must stop expecting `Tasks waiting for review.` on the card.

## Single figures

A single figure is a big serif number (`font-serif`, about 56px). No caption that explains the card.

- Appointments booked: this week's count, from the row whose `week_start` is `currentWeekStart`. Quiet label `This week`. Drop the week table and the target sentence.
- Monthly recurring revenue: the dollar figure only. Drop `Active contracts, per month.`
- Hourly rate: the rate only. Drop the revenue-and-hours sentence. Leave the card hidden.
- Monthly expenses: this month's total from `v_expenses`, summed in a pure helper. Quiet label is the month name (`December`). A real zero prints `$0.00`. Drop the category table. Do not add a widget key. Move `expenses` from hidden to shown in `DEFAULT_LAYOUT`. A saved layout still wins, so a user who already hid it will not see it until they show it.

## Lists

Today's tasks, review inbox, and the other list cards keep their rows. They lose only the sentence under the title. Do not restyle them.

## Hard stops

- No chart library.
- No other widget becomes a bar.
- Do not touch `BobActivityWidget`.
- Do not touch the lead-source files already dirty in this tree (`LeadSourceField`, `lead-source.ts`, `LeadsPage.tsx`, `LeadDetail.tsx`, `LeadFilters.tsx`, `use-businesses.ts`, `20261202610000_d8_lead_source_picklist.sql`, `10_assert_d8.sql`).
- No migration. No live database write. No commit. No push.
- Books gate stays. A non-member still does not see expenses.

## Tests

Red first on the label and the month total. Then the widgets.

`npm run test` and `npm run build` exit 0. Lint on the files you edit is not worse.

Done when the preview at `http://10.0.1.16:5181/dashboard` can show the bar and the big numbers. The calls count stays 0 until the follow-up migration is applied. That apply is not this card.
