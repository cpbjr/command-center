import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragCancelEvent,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import WidgetCard from './WidgetCard'
import type { LayoutItem } from '@/lib/dashboard-layout'
import type { WidgetState } from '@/lib/widgets'
import {
  announceCancel,
  announceDragOver,
  announceDragStart,
  announceDrop,
  dragInstructions,
} from '@/lib/dashboard-a11y'

// The board item plus the catalog fields the card body shows. DashboardPage
// merges these in from the catalog query; the component itself stays free of
// data hooks so it can be tested alone.
export interface BoardItem extends LayoutItem {
  size?: string
  agentDescription?: string
}

interface WidgetBoardProps {
  board: BoardItem[]
  onMove: (key: string, toIndex: number) => void
  onSetState: (key: string, state: WidgetState) => void
  onUndo: () => void
}

// Keep in sync with the heading id in WidgetTray.
const TRAY_HEADING_ID = 'widget-tray-heading'

// How long the Undo bar survives when the layout does not change again.
const UNDO_TIMEOUT_MS = 8000

function signatureOf(board: BoardItem[]): string {
  return board.map((item) => `${item.key}:${item.state}`).join('|')
}

export default function WidgetBoard({ board, onMove, onSetState, onUndo }: WidgetBoardProps) {
  // The Undo bar. `after` is the board signature once the removal lands. The
  // bar shows only while the board still matches it, so a failed save that
  // rolls the pre-remove board back hides the bar on that same render.
  const [toast, setToast] = useState<{
    key: string
    title: string
    after: string
  } | null>(null)
  const handleRefs = useRef(new Map<string, HTMLButtonElement>())
  const restoreFocusKey = useRef<string | null>(null)

  const boardSignature = signatureOf(board)
  const toastVisible = toast !== null && boardSignature === toast.after

  const titleByKey = useMemo(
    () => new Map(board.map((item) => [item.key, item.title])),
    [board],
  )
  const titleOf = useCallback((key: string) => titleByKey.get(key) ?? key, [titleByKey])

  const registerHandle = useCallback((key: string, element: HTMLButtonElement | null) => {
    if (element) handleRefs.current.set(key, element)
    else handleRefs.current.delete(key)
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // Undo brings the card back, so focus returns to the handle it restored.
  // The keyed handle moves with the card on a move, so no focus effect is
  // needed there: the callers focus it directly.
  useEffect(() => {
    const key = restoreFocusKey.current
    if (!key) return
    const element = handleRefs.current.get(key)
    if (!element) return
    element.focus()
    restoreFocusKey.current = null
  }, [board])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), UNDO_TIMEOUT_MS)
    return () => window.clearTimeout(id)
  }, [toast])

  function moveBy(key: string, toIndex: number) {
    onMove(key, toIndex)
    handleRefs.current.get(key)?.focus()
  }

  // Focus the next card, or the previous one when the card was last, or the
  // tray heading when the board is now empty. Runs before the removal so the
  // target elements still exist.
  function focusNeighbour(key: string) {
    const index = board.findIndex((item) => item.key === key)
    const neighbour = board[index + 1] ?? board[index - 1]
    if (neighbour) {
      handleRefs.current.get(neighbour.key)?.focus()
      return
    }
    const trayHeading = document.getElementById(TRAY_HEADING_ID)
    trayHeading?.focus()
  }

  function handleHide(item: BoardItem) {
    focusNeighbour(item.key)
    onSetState(item.key, 'hidden')
  }

  function handleRemove(item: BoardItem) {
    const after = board
      .filter((entry) => entry.key !== item.key)
      .map((entry) => `${entry.key}:${entry.state}`)
      .join('|')
    focusNeighbour(item.key)
    setToast({ key: item.key, title: item.title, after })
    onSetState(item.key, 'removed')
  }

  function handleUndo() {
    if (!toast) return
    restoreFocusKey.current = toast.key
    setToast(null)
    onUndo()
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const toIndex = board.findIndex((item) => item.key === String(over.id))
    if (toIndex === -1) return
    const key = String(active.id)
    onMove(key, toIndex)
    handleRefs.current.get(key)?.focus()
  }

  const accessibility = useMemo(
    () => ({
      announcements: {
        onDragStart: (event: DragStartEvent) =>
          announceDragStart(titleOf(String(event.active.id))),
        onDragOver: (event: DragOverEvent) => {
          const title = titleOf(String(event.active.id))
          if (!event.over) return announceDragStart(title)
          const index = board.findIndex((item) => item.key === String(event.over?.id))
          return announceDragOver(title, index + 1, board.length)
        },
        onDragEnd: (event: DragEndEvent) => {
          const title = titleOf(String(event.active.id))
          if (!event.over) return announceCancel(title)
          const index = board.findIndex((item) => item.key === String(event.over?.id))
          return announceDrop(title, index + 1, board.length)
        },
        onDragCancel: (event: DragCancelEvent) =>
          announceCancel(titleOf(String(event.active.id))),
      },
      screenReaderInstructions: { draggable: dragInstructions() },
    }),
    [board, titleOf],
  )

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Dashboard widgets"
        className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
      >
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          accessibility={accessibility}
        >
          <SortableContext items={board.map((item) => item.key)} strategy={rectSortingStrategy}>
            {board.map((item, index) => (
              <WidgetCard
                key={item.key}
                item={item}
                index={index}
                total={board.length}
                registerHandle={registerHandle}
                onMoveUp={(key) => moveBy(key, index - 1)}
                onMoveDown={(key) => moveBy(key, index + 1)}
                onHide={handleHide}
                onRemove={handleRemove}
              />
            ))}
          </SortableContext>
        </DndContext>
      </section>

      {toastVisible && toast && (
        <div
          role="status"
          className="flex min-h-11 items-center justify-between gap-4 rounded-md bg-pine-deep px-4 py-2 text-sm text-white"
        >
          <span>{toast.title} removed</span>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-white/40 px-3 text-sm font-medium text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
