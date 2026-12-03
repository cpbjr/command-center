import { useCashRunway } from '@/hooks/use-money-widgets'
import { formatMonths, formatWholeDollars, hasCashRunway } from '@/lib/money-widgets'

// Cash and runway: the Business Checking balance, the trailing three-month
// burn and the runway in months. When burn is 0 or cash is not above 0 the
// view returns a null runway and the card says No data yet, never a divide.
export default function CashRunwayWidget() {
  const { data, isLoading, error } = useCashRunway()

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

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Cash, trailing three-month burn and runway</caption>
      <tbody>
        <tr className="border-b border-border-subtle">
          <th scope="row" className="py-1 text-left font-normal text-text-secondary">
            Cash
          </th>
          <td className="py-1 text-right tabular-nums text-text-primary">
            {formatWholeDollars(data.cash)}
          </td>
        </tr>
        <tr className="border-b border-border-subtle">
          <th scope="row" className="py-1 text-left font-normal text-text-secondary">
            Burn (3 months)
          </th>
          <td className="py-1 text-right tabular-nums text-text-primary">
            {formatWholeDollars(data.burn_3mo)}
          </td>
        </tr>
        <tr>
          <th scope="row" className="py-1 text-left font-normal text-text-secondary">
            Runway
          </th>
          <td className="py-1 text-right tabular-nums text-text-primary">
            {formatMonths(data.runway_months)}
          </td>
        </tr>
      </tbody>
    </table>
  )
}
