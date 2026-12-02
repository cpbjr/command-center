import { useRef } from 'react'
import {
  useDashboardLayout,
  useSaveLayout,
  useSavedLayout,
  useWidgetCatalog,
} from '@/hooks/use-dashboard'
import { moveTo, setWidgetState, undoRemove } from '@/lib/dashboard-layout'
import type { SavedSlot } from '@/lib/dashboard-layout'
import type { WidgetState } from '@/lib/widgets'
import WidgetBoard from '@/components/dashboard/WidgetBoard'
import type { BoardItem } from '@/components/dashboard/WidgetBoard'
import WidgetTray from '@/components/dashboard/WidgetTray'

export default function DashboardPage() {
  const { layout, isLoading, error } = useDashboardLayout()
  const catalog = useWidgetCatalog()
  // Same query useDashboardLayout reads, so Retry refetches the layout rows.
  const savedLayout = useSavedLayout()
  const saveLayout = useSaveLayout()
  // The slot a removed card came from, so Undo can put it back.
  const lastRemoved = useRef<SavedSlot | null>(null)

  const catalogByKey = new Map((catalog.data ?? []).map((row) => [row.widget_key, row]))
  const boardItems: BoardItem[] = layout.board.map((item) => {
    const row = catalogByKey.get(item.key)
    return { ...item, size: row?.size, agentDescription: row?.agent_description }
  })

  function handleMove(key: string, toIndex: number) {
    lastRemoved.current = null
    saveLayout.mutate(moveTo(layout, key, toIndex))
  }

  function handleSetState(key: string, state: WidgetState) {
    const result = setWidgetState(layout, key, state)
    lastRemoved.current = state === 'removed' ? result.previous : null
    saveLayout.mutate(result.layout)
  }

  function handleUndo() {
    if (!lastRemoved.current) return
    saveLayout.mutate(undoRemove(layout, lastRemoved.current))
    lastRemoved.current = null
  }

  if (isLoading) {
    return (
      <div className="px-4 py-10 text-sm text-text-tertiary md:px-6">Loading dashboard...</div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-start gap-3 px-4 py-10 md:px-6">
        <p className="text-sm text-text-secondary">Could not load the dashboard.</p>
        <button
          type="button"
          onClick={() => {
            void savedLayout.refetch()
          }}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-pine-mid/40 px-4 text-sm font-medium text-pine-deep hover:bg-pine-light/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-text-primary">Dashboard</h1>
        <p className="mt-1 text-sm text-text-tertiary">
          Drag a card to reorder it, or use its move buttons.
        </p>
      </header>

      {saveLayout.error && (
        <p role="alert" className="text-sm text-destructive">
          Could not save the layout. Your last saved order is back.
        </p>
      )}

      <WidgetBoard
        board={boardItems}
        onMove={handleMove}
        onSetState={handleSetState}
        onUndo={handleUndo}
      />

      <WidgetTray tray={layout.tray} onSetState={handleSetState} />
    </div>
  )
}
