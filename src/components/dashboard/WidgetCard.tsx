import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, EyeOff, GripVertical, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toTitleCase } from '@/lib/card-title'
import { WIDGET_COMPONENTS } from '@/lib/widgets'
import type { WidgetKey } from '@/lib/widgets'
import type { BoardItem } from './WidgetBoard'

interface WidgetCardProps {
  item: BoardItem
  index: number
  total: number
  registerHandle: (key: string, element: HTMLButtonElement | null) => void
  onMoveUp: (key: string) => void
  onMoveDown: (key: string) => void
  onHide: (item: BoardItem) => void
  onRemove: (item: BoardItem) => void
}

// True when the person asked the OS for less motion. dnd-kit still moves the
// card, but the transition is dropped so nothing animates.
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return reduced
}

export default function WidgetCard({
  item,
  index,
  total,
  registerHandle,
  onMoveUp,
  onMoveDown,
  onHide,
  onRemove,
}: WidgetCardProps) {
  const reducedMotion = usePrefersReducedMotion()
  const Body = WIDGET_COMPONENTS[item.key as WidgetKey]
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.key })

  const handleRef = useCallback(
    (element: HTMLButtonElement | null) => {
      setActivatorNodeRef(element)
      registerHandle(item.key, element)
    },
    [item.key, registerHandle, setActivatorNodeRef],
  )

  const handleClass = cn(
    'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border-light text-text-tertiary',
    'hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid',
    'cursor-grab active:cursor-grabbing',
  )

  const actionClass = cn(
    'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-text-tertiary md:h-8 md:w-8',
    'hover:bg-cream hover:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid',
    'disabled:cursor-not-allowed disabled:opacity-40',
  )

  const title = toTitleCase(item.title)

  return (
    <article
      ref={setNodeRef}
      data-widget={item.key}
      style={{
        transform: CSS.Transform.toString(transform),
        transition: reducedMotion ? undefined : transition,
        opacity: isDragging ? 0.6 : undefined,
      }}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm',
        item.size === 'large' && 'lg:col-span-3',
      )}
    >
      {/* The title row holds the name and the drag grip, nothing else. */}
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 flex-1 text-[1.2rem] font-semibold text-text-primary">{title}</h2>
        <div className="shrink-0">
          <button
            type="button"
            ref={handleRef}
            className={handleClass}
            {...attributes}
            {...listeners}
            aria-label={`Move ${title}`}
            title={`Drag ${title}`}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div data-card-body className="min-w-0 overflow-hidden">
        {Body ? (
          <Suspense fallback={<p className="mt-3 text-sm text-text-tertiary">Loading...</p>}>
            <Body />
          </Suspense>
        ) : (
          <p className="mt-2 text-xs text-text-tertiary">Data arrives in a later card.</p>
        )}
      </div>

      {/* The order and visibility controls sit at the bottom of the card. */}
      <div
        data-card-actions
        className="mt-3 flex items-center gap-1 border-t border-border-subtle pt-2"
      >
        <button
          type="button"
          onClick={() => onMoveUp(item.key)}
          disabled={index === 0}
          aria-disabled={index === 0}
          aria-label={`Move ${title} up`}
          title={`Move ${title} up`}
          className={actionClass}
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onMoveDown(item.key)}
          disabled={index === total - 1}
          aria-disabled={index === total - 1}
          aria-label={`Move ${title} down`}
          title={`Move ${title} down`}
          className={actionClass}
        >
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onHide(item)}
          aria-label={`Hide ${title}`}
          title={`Hide ${title}`}
          className={actionClass}
        >
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onRemove(item)}
          aria-label={`Remove ${title}`}
          title={`Remove ${title}`}
          className={actionClass}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  )
}
