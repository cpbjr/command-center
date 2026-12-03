import { cn } from '@/lib/utils'
import { toTitleCase } from '@/lib/card-title'
import type { LayoutItem } from '@/lib/dashboard-layout'
import type { WidgetState } from '@/lib/widgets'

// Keep in sync with the id WidgetBoard focuses when the board becomes empty.
const TRAY_HEADING_ID = 'widget-tray-heading'

interface WidgetTrayProps {
  tray: LayoutItem[]
  onSetState: (key: string, state: WidgetState) => void
}

interface TrayGroupProps {
  heading: string
  items: LayoutItem[]
  actionLabel: (title: string) => string
  actionText: string
  onAction: (item: LayoutItem) => void
}

function TrayGroup({ heading, items, actionLabel, actionText, onAction }: TrayGroupProps) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-meta">{heading}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-text-tertiary">None</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.key}
              className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border-light bg-warmwhite px-3 py-1.5"
            >
              <span className="text-sm text-text-secondary">{toTitleCase(item.title)}</span>
              <button
                type="button"
                aria-label={actionLabel(toTitleCase(item.title))}
                onClick={() => onAction(item)}
                className={cn(
                  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-pine-mid/40 px-3 text-sm font-medium text-pine-deep',
                  'hover:bg-pine-light/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid',
                )}
              >
                {actionText}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function WidgetTray({ tray, onSetState }: WidgetTrayProps) {
  const hidden = tray.filter((item) => item.state === 'hidden')
  const removed = tray.filter((item) => item.state === 'removed')

  return (
    <section
      aria-labelledby={TRAY_HEADING_ID}
      className="rounded-lg border border-border-subtle bg-cream/40 p-4"
    >
      <h2 id={TRAY_HEADING_ID} tabIndex={-1} className="text-label-serif text-text-primary">
        Widgets
      </h2>

      {tray.length === 0 ? (
        <p className="mt-2 text-sm text-text-tertiary">Nothing hidden or removed</p>
      ) : (
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <TrayGroup
            heading="Hidden"
            items={hidden}
            actionLabel={(title) => `Show ${title}`}
            actionText="Show"
            onAction={(item) => onSetState(item.key, 'shown')}
          />
          <TrayGroup
            heading="Removed"
            items={removed}
            actionLabel={(title) => `Add ${title}`}
            actionText="Add"
            onAction={(item) => onSetState(item.key, 'shown')}
          />
        </div>
      )}
    </section>
  )
}
