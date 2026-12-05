import { Suspense, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useWidgetCatalog } from '@/hooks/use-dashboard'
import { useBusiness } from '@/hooks/use-businesses'
import { WIDGET_COMPONENTS } from '@/lib/widgets'
import type { WidgetKey } from '@/lib/widgets'
import { FINANCES_WIDGETS, SALES_WIDGETS, parseTab } from '@/lib/dashboard-tabs'
import type { DashboardTab } from '@/lib/dashboard-tabs'
import { toTitleCase } from '@/lib/card-title'
import DashboardTabs from '@/components/dashboard/DashboardTabs'
import GateStrip from '@/components/dashboard/GateStrip'
import CallList from '@/components/dashboard/CallList'
import DueOrOverdue from '@/components/dashboard/DueOrOverdue'
import ReviewInboxWidget from '@/components/dashboard/ReviewInboxWidget'
import { LeadDetail } from '@/components/leads/LeadDetail'

// One card body from the registry, lazy-loaded. A key with no entry still
// renders, the same as the old board.
function WidgetBody({ widgetKey }: { widgetKey: WidgetKey }) {
  const Body = WIDGET_COMPONENTS[widgetKey]
  if (!Body) {
    return <p className="mt-2 text-xs text-text-tertiary">Data arrives in a later card.</p>
  }
  return (
    <Suspense fallback={<p className="mt-3 text-sm text-text-tertiary">Loading...</p>}>
      <Body />
    </Suspense>
  )
}

// One fixed column, in the order the recipe gives. No drag, no tray, no saved
// layout: the tab decides the order.
function WidgetColumn({
  widgets,
  titles,
}: {
  widgets: WidgetKey[]
  titles: Map<string, string>
}) {
  return (
    <div className="flex flex-col gap-6">
      {widgets.map((key) => (
        <article
          key={key}
          data-widget={key}
          className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm"
        >
          <h2 className="text-[1.2rem] font-semibold text-text-primary">
            {toTitleCase(titles.get(key) ?? key.replace(/_/g, ' '))}
          </h2>
          <div data-card-body className="min-w-0 overflow-hidden">
            <WidgetBody widgetKey={key} />
          </div>
        </article>
      ))}
    </div>
  )
}

// Today is the call list, the due list and the review inbox. Nothing else.
function TodayColumn({ today }: { today: Date }) {
  const [openLeadId, setOpenLeadId] = useState<string | null>(null)
  const { data: openLead } = useBusiness(openLeadId)

  return (
    <div className="flex flex-col gap-6">
      <section className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm">
        <CallList today={today} onOpenLead={setOpenLeadId} />
      </section>

      <section className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm">
        <DueOrOverdue today={today} />
      </section>

      <section className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm">
        <h2 className="text-[1.2rem] font-semibold text-text-primary">Review inbox</h2>
        <ReviewInboxWidget />
      </section>

      <LeadDetail
        business={openLead ?? null}
        open={openLeadId !== null}
        onOpenChange={(open) => {
          if (!open) setOpenLeadId(null)
        }}
      />
    </div>
  )
}

export default function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const active = parseTab(searchParams.get('tab'))
  const today = useMemo(() => new Date(), [])
  const catalog = useWidgetCatalog()

  const titles = new Map((catalog.data ?? []).map((row) => [row.widget_key, row.title]))

  function selectTab(tab: DashboardTab) {
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-text-primary">Dashboard</h1>
      </header>

      <DashboardTabs active={active} onChange={selectTab} />

      <GateStrip today={today} />

      {active === 'today' && <TodayColumn today={today} />}
      {active === 'sales' && <WidgetColumn widgets={SALES_WIDGETS} titles={titles} />}
      {active === 'finances' && <WidgetColumn widgets={FINANCES_WIDGETS} titles={titles} />}
    </div>
  )
}
