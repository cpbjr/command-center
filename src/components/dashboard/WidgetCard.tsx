import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { cn } from '@/lib/utils'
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
    'inline-flex min-h-11 items-center justify-center rounded-md border border-border-light px-3 text-sm font-medium text-text-secondary',
    'hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid',
    'disabled:cursor-not-allowed disabled:opacity-40',
  )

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
        'flex flex-col rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm',
        item.size === 'large' && 'lg:col-span-3',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-base font-semibold text-text-primary">{item.title}</h2>
        <button
          type="button"
          ref={handleRef}
          className={handleClass}
          {...attributes}
          {...listeners}
          aria-label={`Move ${item.title}`}
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {item.agentDescription && (
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">{item.agentDescription}</p>
      )}

      {Body ? (
        <Suspense fallback={<p className="mt-3 text-sm text-text-tertiary">Loading...</p>}>
          <Body />
        </Suspense>
      ) : (
        <p className="mt-2 text-xs text-text-tertiary">Data arrives in a later card.</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onMoveUp(item.key)}
          disabled={index === 0}
          aria-disabled={index === 0}
          className={actionClass}
        >
          Move {item.title} up
        </button>
        <button
          type="button"
          onClick={() => onMoveDown(item.key)}
          disabled={index === total - 1}
          aria-disabled={index === total - 1}
          className={actionClass}
        >
          Move {item.title} down
        </button>
        <button type="button" onClick={() => onHide(item)} className={actionClass}>
          Hide {item.title}
        </button>
        <button type="button" onClick={() => onRemove(item)} className={actionClass}>
          Remove {item.title}
        </button>
      </div>
    </article>
  )
}
