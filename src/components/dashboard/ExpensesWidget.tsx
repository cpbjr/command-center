import { useExpenses } from '@/hooks/use-money-widgets'
import {
  currentMonthName,
  currentMonthStart,
  formatWholeDollars,
  hasExpenses,
  sumExpensesForMonth,
} from '@/lib/money-widgets'

// Monthly expenses: this month's total as the one figure, with the month name
// under it. The view returns one row per month and category, so the sum comes
// from the pure helper. A real 0 prints as $0. No category table.
export default function ExpensesWidget() {
  const { data, isLoading, error } = useExpenses()
  const rows = data ?? []
  const now = new Date()
  const total = sumExpensesForMonth(rows, currentMonthStart(now))

  if (isLoading) {
    return <p className="mt-3 text-sm text-text-tertiary">Loading...</p>
  }

  if (error) {
    return (
      <p role="alert" className="mt-3 text-sm text-destructive">
        Could not load this card.
      </p>
    )
  }

  if (!hasExpenses(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <div className="mt-3">
      <p className="font-serif text-[56px] font-bold leading-none tracking-tight tabular-nums text-text-primary">
        {formatWholeDollars(total)}
      </p>
      <p className="mt-2 text-xs text-text-tertiary">{currentMonthName(now)}</p>
    </div>
  )
}
