import { useEffect, useState } from 'react'
import { usePnl } from '@/hooks/use-money-widgets'
import { formatMonth, formatWholeDollars, hasPnl, sortPnlRows } from '@/lib/money-widgets'

// At the phone width each month stacks into labelled rows, like the cash and
// runway card, so five money cells never push the card sideways. A laptop
// keeps the table.
const PHONE_QUERY = '(max-width: 639px)'

function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia(PHONE_QUERY).matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(PHONE_QUERY)
    const onChange = (event: MediaQueryListEvent) => setIsPhone(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return isPhone
}

function MonthRows({
  month,
  revenue,
  expenses,
  net,
  owed,
}: {
  month: string
  revenue: string
  expenses: string
  net: string
  owed: string
}) {
  const cells = [
    { label: 'Revenue', value: revenue, primary: true },
    { label: 'Expenses', value: expenses, primary: false },
    { label: 'Net', value: net, primary: true },
    { label: 'Owed to you', value: owed, primary: false },
  ]

  return (
    <div className="min-w-0">
      <h3 className="text-sm font-medium text-text-primary">{month}</h3>
      <dl className="mt-1 space-y-1">
        {cells.map((cell) => (
          <div key={cell.label} className="flex min-w-0 items-baseline justify-between gap-3">
            <dt className="text-text-secondary">{cell.label}</dt>
            <dd
              className={`shrink-0 tabular-nums ${
                cell.primary ? 'text-text-primary' : 'text-text-secondary'
              }`}
            >
              {cell.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

// Profit and loss: one row per month with activity. Revenue, expenses, net and
// the owner-paid share as "Owed to you". A negative net prints plainly.
export default function PnlWidget() {
  const { data, isLoading, error } = usePnl()
  const rows = sortPnlRows(data ?? [])
  const isPhone = useIsPhone()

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

  if (!hasPnl(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  if (isPhone) {
    return (
      <div className="mt-3 space-y-4">
        {rows.map((row) => (
          <MonthRows
            key={row.month}
            month={formatMonth(row.month)}
            revenue={formatWholeDollars(row.revenue)}
            expenses={formatWholeDollars(row.expenses)}
            net={formatWholeDollars(row.net)}
            owed={formatWholeDollars(row.owed_to_owner)}
          />
        ))}
      </div>
    )
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Monthly revenue, expenses, net and owner-paid costs</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Month
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Revenue
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Expenses
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Net
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Owed to you
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.month} className="border-b border-border-subtle last:border-0">
            <th scope="row" className="py-1 text-left font-normal text-text-secondary">
              {formatMonth(row.month)}
            </th>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {formatWholeDollars(row.revenue)}
            </td>
            <td className="py-1 text-right tabular-nums text-text-secondary">
              {formatWholeDollars(row.expenses)}
            </td>
            <td className="py-1 text-right tabular-nums text-text-primary">
              {formatWholeDollars(row.net)}
            </td>
            <td className="py-1 text-right tabular-nums text-text-secondary">
              {formatWholeDollars(row.owed_to_owner)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
