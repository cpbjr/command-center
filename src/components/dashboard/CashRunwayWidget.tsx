import { useEffect, useState } from 'react'
import { useCashRunway } from '@/hooks/use-money-widgets'
import { formatMonths, formatWholeDollars, hasCashRunway } from '@/lib/money-widgets'

// The phone gets the same three labelled rows without a table, so a long label
// wraps instead of widening the card. The laptop keeps the table.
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

// Cash and runway: the Business Checking balance, the trailing three-month
// burn and the runway in months. When burn is 0 or cash is not above 0 the
// view returns a null runway and the card says No data yet, never a divide.
export default function CashRunwayWidget() {
  const { data, isLoading, error } = useCashRunway()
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

  if (!hasCashRunway(data)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  const rows = [
    { label: 'Cash', value: formatWholeDollars(data.cash) },
    { label: 'Burn (3 months)', value: formatWholeDollars(data.burn_3mo) },
    { label: 'Runway', value: formatMonths(data.runway_months) },
  ]

  if (isPhone) {
    return (
      <dl className="mt-3 space-y-2 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex min-w-0 items-baseline justify-between gap-3">
            <dt className="min-w-0 break-words text-text-secondary">{row.label}</dt>
            <dd className="shrink-0 tabular-nums text-text-primary">{row.value}</dd>
          </div>
        ))}
      </dl>
    )
  }

  return (
    <table className="mt-3 w-full table-fixed text-sm">
      <caption className="sr-only">Cash, trailing three-month burn and runway</caption>
      <tbody>
        {rows.map((row, index) => (
          <tr
            key={row.label}
            className={index < rows.length - 1 ? 'border-b border-border-subtle' : undefined}
          >
            <th scope="row" className="break-words py-1 text-left font-normal text-text-secondary">
              {row.label}
            </th>
            <td className="py-1 text-right tabular-nums text-text-primary">{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
