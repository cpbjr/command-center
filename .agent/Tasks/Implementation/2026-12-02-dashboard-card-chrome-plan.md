# Dashboard card chrome

Base: `feature/dashboard-followup`, dirty. Do not commit. Do not push. Do not migrate.

Christopher named this cut on 2026-12-02. The popup, due and overdue split, inbox click actions, and the jump to the task board are walked back. Do not build them.

## Outcome

Four display changes on the dashboard cards. Nothing else.

1. Every card title renders in Title Case. The catalog strings stay as they are. A display helper does the casing, so no migration is required.
2. The card title is 20 percent larger than `text-base`. That is `text-[1.2rem]`, not `text-lg` and not `text-xl`.
3. The up, down, hide, and remove icons sit at the bottom of the card. The drag handle stays in the upper right, and it remains the only control in the title row. `registerHandle` still points at that grip button.
4. Today's tasks shows one number. It is the count of rows from `wpa.v_today_tasks`: open tasks due today or earlier, including Blocked. A successful empty result prints `0`, not "No data yet". No list. No popup. No link.
5. Monthly recurring revenue prints as a whole dollar. No cents. Other money cards keep cents.

The review inbox stays the list it is now.

## Title Case

Capitalize each word. Leave these lower unless they are the first word: and, by, of, the, a, an, for, to, in.

`Today's tasks` becomes `Today's Tasks`. `Profit and loss` becomes `Profit and Loss`. `Revenue by client` becomes `Revenue by Client`.

Do not title-case task names, company names, or any other body text.

Use the helper on the card heading and in the widget tray, so the name is one name. The larger size applies only to the card heading.

## Task count

`wpa.v_today_tasks` (`supabase/migrations/20261202400000_d5_today_widgets.sql` lines 30-47) has no row cap. The number is the length of the rows the hook returns. Done is already excluded. A blocked task that is due today or earlier still counts.

The figure uses the same standout size as the other single-number cards: `font-serif text-[56px] font-bold leading-none`.

Loading still says `Loading...`. A failed read still says `Could not load this card.`

## Whole dollars

Add `formatWholeDollars` beside `formatMoney`. Do not change `formatMoney`. Expenses, profit and loss, and the other money cards still print cents.

Round half up to the nearest dollar.

- `1237.5` prints `$1,238`
- `1237.49` prints `$1,237`
- `0` prints `$0`
- `-100.4` prints `-$100`
- null, undefined, and empty still print `No data yet`

Only `MrrWidget` calls the new helper.

## Do not

- Do not edit the review inbox, Bob activity, lead source, or any migration.
- Do not add a route. Do not open `TaskDetail` from the tasks card.
- Do not stop the preview server on port 5181.
- Do not commit. Do not push. Do not deploy.

## Tests

Red first, then green.

- Title Case helper: the three examples above, plus a first-word `And` if one is ever passed.
- The card heading uses `text-[1.2rem]`. The grip is the only button in the title row. The four action buttons are in a footer after the body. The grip accessible name still includes the title.
- Today's tasks prints `0` for an empty success, prints the row count when a blocked row is included, and renders no task-title button.
- `formatMoney(1237.1)` is still `$1,237.10`. `formatWholeDollars` matches the table above. The MRR card shows `$0` for a real zero. The expenses `$0.00` assertions stay.

## Done when

`npm run test` exits 0. `npm run build` exits 0. The preview at `http://10.0.1.16:5181/dashboard` is left running.
