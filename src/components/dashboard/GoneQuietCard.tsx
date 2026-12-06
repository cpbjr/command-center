import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useQuietLeads } from '@/hooks/use-crm-widgets'
import { useMoveToStage } from '@/hooks/use-businesses'
import { useAddActivity } from '@/hooks/use-activity'
import { queryKeys } from '@/lib/query-keys'
import { daysQuietLabel, stageLabel } from '@/lib/crm-widgets'
import type { QuietLeadRow } from '@/lib/crm-widgets'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

// The one window this card reads: the same fourteen days the Sales quiet card
// asks for, through the same hook.
export const GONE_QUIET_DAYS = 14

// Rows print before the card asks for a click, the same as QuietLeadsWidget.
const ROW_LIMIT = 10

export const GHOSTED_NOTE = 'Ghosted: no reply in 14 days. Dropped.'

interface GoneQuietCardProps {
  onOpenLead: (id: string) => void
}

// Leads the quiet leads function returned, newest quiet first, as it returned
// them. The function already narrows to the lead stage: the card never filters
// a stage out or adds one back.
export default function GoneQuietCard({ onOpenLead }: GoneQuietCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [confirming, setConfirming] = useState<QuietLeadRow | null>(null)
  const [moveFailed, setMoveFailed] = useState(false)

  const { data, isLoading, error } = useQuietLeads(GONE_QUIET_DAYS)
  const moveToStage = useMoveToStage()
  const addActivity = useAddActivity()
  const queryClient = useQueryClient()

  const rows = data ?? []
  const visibleRows = expanded ? rows : rows.slice(0, ROW_LIMIT)
  const hasMore = rows.length > ROW_LIMIT
  const pending = Boolean(moveToStage.isPending || addActivity.isPending)

  async function moveToDropped() {
    const row = confirming
    if (!row) return
    setMoveFailed(false)
    try {
      // The app's one stage path, so the stage history trigger fires.
      await moveToStage.mutateAsync({ id: row.business_id, stage: 'dropped' })
      await addActivity.mutateAsync({
        business_id: row.business_id,
        type: 'note',
        summary: GHOSTED_NOTE,
      })
      // The row leaves when the quiet list refetches, with no reload.
      await queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.quietLeadsRoot() })
      setConfirming(null)
    } catch {
      setMoveFailed(true)
    }
  }

  return (
    <section aria-labelledby="gone-quiet">
      <h2 id="gone-quiet" className="text-[1.2rem] font-semibold text-text-primary">
        Gone quiet
      </h2>

      {isLoading && <p className="mt-3 text-sm text-text-tertiary">Loading...</p>}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Could not load
        </p>
      )}

      {!isLoading && !error && rows.length === 0 && (
        <p className="mt-3 text-sm text-text-tertiary">No leads gone quiet</p>
      )}

      {!isLoading && !error && rows.length > 0 && (
        <ul className="mt-2 divide-y divide-border-subtle">
          {visibleRows.map((row) => (
            <li key={row.business_id} className="flex min-h-11 items-center gap-3 py-2">
              <button
                type="button"
                onClick={() => onOpenLead(row.business_id)}
                className="min-w-0 flex-1 truncate text-left text-sm text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid"
              >
                {row.business_name}
              </button>

              <span className="shrink-0 text-xs tabular-nums text-text-secondary">
                {row.days_quiet === null ? 'No touch' : `${daysQuietLabel(row.days_quiet)} quiet`}
              </span>

              <span className="shrink-0 text-xs text-text-tertiary">{stageLabel(row.stage)}</span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => {
                  setMoveFailed(false)
                  setConfirming(row)
                }}
              >
                Ghosted
              </Button>
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? 'Show fewer' : `Show all ${rows.length}`}
        </Button>
      )}

      <Dialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Move {confirming?.business_name} to Dropped?</DialogTitle>
            <DialogDescription>
              The lead leaves the pipeline and gets one note on its activity feed.
            </DialogDescription>
          </DialogHeader>

          {moveFailed && (
            <p role="alert" className="text-sm text-destructive">
              Could not move this lead
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={moveToDropped} disabled={pending}>
              Move
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
