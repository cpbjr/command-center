import { useSalesStops } from '@/hooks/use-sales'
import { stopRuleCounts } from '@/lib/sales'

const RULE_LABELS = {
  touchesNoConversation: '60 touches, no conversation',
  conversationsNoClose: '15 conversations, no close',
} as const

function RuleFigure({ count }: { count: number }) {
  return (
    <span className="tabular-nums text-text-primary">
      {count}
      {count >= 1 && <span className="text-text-secondary"> Stop</span>}
    </span>
  )
}

// The two stop rules, as two counts. A business with no activity at all
// contributes nothing, so both lines print 0.
export default function StopRules() {
  const { data, isLoading, error } = useSalesStops()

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

  const counts = stopRuleCounts(data ?? [])

  return (
    <dl className="mt-3 space-y-2 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-text-secondary">{RULE_LABELS.touchesNoConversation}</dt>
        <dd className="shrink-0">
          <RuleFigure count={counts.touchesNoConversation} />
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-text-secondary">{RULE_LABELS.conversationsNoClose}</dt>
        <dd className="shrink-0">
          <RuleFigure count={counts.conversationsNoClose} />
        </dd>
      </div>
    </dl>
  )
}
