import { cn } from '@/lib/utils'
import { TAB_LABELS, TABS } from '@/lib/dashboard-tabs'
import type { DashboardTab } from '@/lib/dashboard-tabs'

interface DashboardTabsProps {
  active: DashboardTab
  onChange: (tab: DashboardTab) => void
}

// Existing line tabs: active is primary and semibold with an underline, an
// inactive label is tertiary. No pill, no icon.
export default function DashboardTabs({ active, onChange }: DashboardTabsProps) {
  return (
    <nav aria-label="Dashboard sections" className="flex w-full border-b border-border-subtle">
      {TABS.map((tab) => (
        <button
          key={tab}
          type="button"
          onClick={() => onChange(tab)}
          aria-current={active === tab ? 'page' : undefined}
          className={cn(
            '-mb-px flex min-h-11 flex-1 items-center justify-center border-b-2 px-3 text-sm',
            'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid',
            active === tab
              ? 'border-pine-deep font-semibold text-text-primary'
              : 'border-transparent text-text-tertiary hover:text-text-secondary',
          )}
        >
          {TAB_LABELS[tab]}
        </button>
      ))}
    </nav>
  )
}
