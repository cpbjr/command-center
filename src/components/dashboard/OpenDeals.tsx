import { useOpenDeals } from '@/hooks/use-sales'

// Open deals: businesses in an open stage that somebody has put a monthly
// number on, highest proposed value first. Days come from the stage date, and
// a business without one sits last and reads No date. The next action is the
// latest action row, or None. The name opens the lead sheet.
export default function OpenDeals({
  today,
  onOpenBusiness,
}: {
  today: Date
  onOpenBusiness: (businessId: string) => void
}) {
  const { data, isLoading, error } = useOpenDeals(today)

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

  if (!data || data.length === 0) {
    return <p className="mt-3 text-sm text-text-tertiary">No deals with a value yet</p>
  }

  return (
    <ul className="mt-3 divide-y divide-border-subtle">
      {data.map((deal) => (
        <li key={deal.businessId} className="min-w-0 py-2 first:pt-0 last:pb-0">
          <div className="flex min-w-0 items-baseline justify-between gap-3">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onOpenBusiness(deal.businessId)}
                className="block max-w-full truncate text-left text-sm font-medium text-text-primary hover:underline"
              >
                {deal.name}
              </button>
              <p className="truncate text-xs text-text-tertiary">{deal.stage}</p>
            </div>
            <span className="shrink-0 tabular-nums text-sm text-text-primary">
              {deal.valueLabel} · {deal.daysLabel}
            </span>
          </div>
          <p className="mt-1 truncate text-sm text-text-secondary">{deal.nextAction}</p>
        </li>
      ))}
    </ul>
  )
}
