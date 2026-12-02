import { useState } from 'react'
import { useStageMovement } from '@/hooks/use-crm-widgets'
import {
  MOVEMENT_PERIODS,
  formatMovementDate,
  stageLabel,
} from '@/lib/crm-widgets'
import type { MovementPeriod } from '@/lib/crm-widgets'
import { cn } from '@/lib/utils'

const periodButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-md border px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid'

// Stage movement: companies that changed stage inside the window, newest first.
// Two plain periods, both readable as text, no chart.
export default function StageMovementWidget() {
  const [period, setPeriod] = useState<MovementPeriod>('week')
  const { data, isLoading, error } = useStageMovement(period)
  const rows = data ?? []

  return (
    <div className="mt-3">
      <div role="group" aria-label="Movement period" className="flex flex-wrap gap-2">
        {MOVEMENT_PERIODS.map((option) => {
          const active = option.value === period
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => setPeriod(option.value)}
              className={cn(
                periodButtonClass,
                active
                  ? 'border-pine-mid bg-pine-light/20 text-pine-deep'
                  : 'border-border-light text-text-secondary hover:bg-cream',
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>

      {isLoading && <p className="mt-3 text-sm text-text-tertiary">Loading...</p>}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Could not load this card.
        </p>
      )}

      {!isLoading && !error && rows.length === 0 && (
        <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
      )}

      {rows.length > 0 && (
        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">Companies that changed stage in this period</caption>
          <thead>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
              <th scope="col" className="py-1 font-medium">
                Company
              </th>
              <th scope="col" className="py-1 font-medium">
                Change
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Date
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={`${row.business_id}-${row.changed_at}`}
                className="border-b border-border-subtle last:border-0"
              >
                <th scope="row" className="py-1 text-left font-normal text-text-primary">
                  {row.business_name}
                </th>
                <td className="py-1 text-text-secondary">
                  {stageLabel(row.from_stage) || 'Start'} to {stageLabel(row.to_stage)}
                </td>
                <td className="py-1 text-right whitespace-nowrap text-text-secondary">
                  {formatMovementDate(row.changed_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
