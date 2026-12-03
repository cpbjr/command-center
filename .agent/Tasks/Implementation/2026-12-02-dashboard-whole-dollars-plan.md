# Dashboard whole dollars and inbox sheet actions

Base: `feature/dashboard-followup`, dirty. Do not commit. Do not push. Do not migrate.

Christopher named this cut on 2026-12-02. Expenses print as a whole dollar. No money figure on the dashboard prints cents. The inbox task sheet can approve or deny. Days, months, and hours are not money and stay as they are.

## Whole dollars

Use `formatWholeDollars` from `src/lib/money-widgets.ts`. Do not change `formatMoney`. Half up, same as monthly recurring revenue.

These dashboard call sites switch off `formatMoney` or `formatEstimatedValue`:

- `ExpensesWidget.tsx` the month total
- `PnlWidget.tsx` revenue, expenses, net, owed to owner
- `CashRunwayWidget.tsx` cash and burn
- `HourlyRateWidget.tsx` the rate
- `RevenueByClientWidget.tsx` each client total
- `OverdueInvoicesWidget.tsx` each invoice total
- `PipelineValueWidget.tsx` each stage and the total

A real zero prints `$0`. Null still prints `No data yet`. A negative still prints with the minus sign and no cents.

## Inbox sheet

`ReviewInboxWidget` already approves and denies from the list. The sheet it opens is `TaskDetail`, and that sheet has no approve or deny.

Add those two actions to the sheet only when the inbox opens it. The tasks page sheet stays as it is.

Approve does what the list button does: status `done`, and a task event whose body is `Approved.`

Deny does what the list button does: a note is required, then status `todo` and `assigned_to` `bob`. An empty note does not write.

The list buttons stay.

## Do not

- Do not edit migrations, lead source, or Bob activity.
- Do not stop the preview server on port 5181.
- Do not commit. Do not push. Do not deploy.
- Do not add approve or deny to the tasks page sheet.

## Tests

Red first, then green.

- Expenses, profit and loss, cash, hourly rate, revenue by client, overdue invoices, and pipeline value print `$0` or `$1,238` for the half-up cases, never `$0.00`.
- `formatMoney(1237.1)` is still `$1,237.10`.
- The inbox sheet shows Approve and Deny. Approve calls the same update the list uses. Deny with an empty note does not call it.

## Done when

`npm run test` exits 0. `npm run build` exits 0. Port 5181 is still listening.
