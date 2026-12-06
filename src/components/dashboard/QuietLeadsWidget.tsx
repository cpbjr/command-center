import { useState } from 'react'
import { useQuietLeads } from '@/hooks/use-crm-widgets'
import {
  DEFAULT_QUIET_LEAD_DAYS,
  QUIET_LEAD_DAY_OPTIONS,
  daysQuietLabel,
  formatMovementDate,
  stageLabel,
} from '@/lib/crm-widgets'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const dayButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-md border px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid'

// The name reads the same as an Open deals or Calls to Make name, and keeps a
// 44px row under it so the row height does not change.
const nameButtonClass =
  'inline-flex min-h-11 items-center text-left underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid'

// How many quiet leads the table prints before it asks for a click.
const QUIET_LEAD_ROW_LIMIT = 10

interface QuietLeadsWidgetProps {
  // Handed in by the Sales column, which owns the one lead sheet. A card
  // rendered anywhere else gets no handler and prints the name as plain text,
  // so it never shows a button that does nothing.
  onOpenBusiness?: (businessId: string) => void
}

// Quiet leads: open leads and prospects with no call, email or text in the
// chosen number of days. The count is a table of text, not a chart. Ten rows
// print at rest, the rest are one outline button away. The name opens the
// lead sheet when the card was given a handler.
export default function QuietLeadsWidget({ onOpenBusiness }: QuietLeadsWidgetProps) {
  const [days, setDays] = useState<number>(DEFAULT_QUIET_LEAD_DAYS)
  // The day count the list was expanded for. Changing days makes this stale,
  // so the list falls back to collapsed without an effect. Nothing persists
  // across a reload.
  const [expandedForDays, setExpandedForDays] = useState<number | null>(null)
  const { data, isLoading, error } = useQuietLeads(days)
  const rows = data ?? []
  const expanded = expandedForDays === days
  const visibleRows = expanded ? rows : rows.slice(0, QUIET_LEAD_ROW_LIMIT)
  const hasMore = rows.length > QUIET_LEAD_ROW_LIMIT

  return (
    <div className="mt-3">
      <div role="group" aria-label="Quiet lead days" className="flex flex-wrap gap-2">
        {QUIET_LEAD_DAY_OPTIONS.map((option) => {
          const active = option === days
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => setDays(option)}
              className={cn(
                dayButtonClass,
                active
                  ? 'border-pine-mid bg-pine-light/20 text-pine-deep'
                  : 'border-border-light text-text-secondary hover:bg-cream',
              )}
            >
              {option} days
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
          <caption className="sr-only">
            Open leads and prospects with no call, email or text in {days} days
          </caption>
          <thead>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
              <th scope="col" className="py-1 font-medium">
                Company
              </th>
              <th scope="col" className="py-1 font-medium">
                Stage
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Last touch
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Quiet
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.business_id} className="border-b border-border-subtle last:border-0">
                <th scope="row" className="py-1 text-left font-normal text-text-primary">
                  {onOpenBusiness ? (
                    <button
                      type="button"
                      onClick={() => onOpenBusiness(row.business_id)}
                      className={nameButtonClass}
                    >
                      {row.business_name}
                    </button>
                  ) : (
                    row.business_name
                  )}
                </th>
                <td className="py-1 text-text-secondary">{stageLabel(row.stage)}</td>
                <td className="py-1 text-right text-text-secondary">
                  {row.last_touch ? formatMovementDate(row.last_touch) : 'None'}
                </td>
                <td className="py-1 text-right whitespace-nowrap tabular-nums text-text-secondary">
                  {daysQuietLabel(row.days_quiet)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {hasMore && (
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full"
          onClick={() => setExpandedForDays(expanded ? null : days)}
        >
          {expanded ? 'Show fewer' : `Show all ${rows.length}`}
        </Button>
      )}
    </div>
  )
}
