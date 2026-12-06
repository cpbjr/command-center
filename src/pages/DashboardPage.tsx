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
import GoneQuietCard from '@/components/dashboard/GoneQuietCard'
import DueOrOverdue from '@/components/dashboard/DueOrOverdue'
import ReviewInboxWidget from '@/components/dashboard/ReviewInboxWidget'
import CallsPace from '@/components/dashboard/CallsPace'
import OpenDeals from '@/components/dashboard/OpenDeals'
import { LeadDetail } from '@/components/leads/LeadDetail'

// The page date in full. Denver, because that is the day the business runs on.
const denverLongDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Denver',
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
})

// One card body from the registry, lazy-loaded. A key with no entry still
// renders, the same as the old board. The lead opener travels with the body so
// a card that opens a business opens the one sheet the column owns.
function WidgetBody({
  widgetKey,
  onOpenBusiness,
}: {
  widgetKey: WidgetKey
  onOpenBusiness?: (businessId: string) => void
}) {
  const Body = WIDGET_COMPONENTS[widgetKey]
  if (!Body) {
    return <p className="mt-2 text-xs text-text-tertiary">Data arrives in a later card.</p>
  }
  return (
    <Suspense fallback={<p className="mt-3 text-sm text-text-tertiary">Loading...</p>}>
      <Body onOpenBusiness={onOpenBusiness} />
    </Suspense>
  )
}

// One fixed column, in the order the recipe gives. No drag, no tray, no saved
// layout: the tab decides the order.
function WidgetColumn({
  widgets,
  titles,
  onOpenBusiness,
}: {
  widgets: WidgetKey[]
  titles: Map<string, string>
  onOpenBusiness?: (businessId: string) => void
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
            <WidgetBody widgetKey={key} onOpenBusiness={onOpenBusiness} />
          </div>
        </article>
      ))}
    </div>
  )
}

// The Sales tab opens with the numbers, in the recipe order, then the existing
// sales widgets. The calls card replaces the old weekly outreach card here:
// there is one bar, and the new pace line owns it.
function SalesColumn({
  today,
  titles,
}: {
  today: Date
  titles: Map<string, string>
}) {
  const [openBusinessId, setOpenBusinessId] = useState<string | null>(null)
  const { data: openBusiness } = useBusiness(openBusinessId)
  const remaining = SALES_WIDGETS.filter((key) => key !== 'weekly_outreach')

  return (
    <div className="flex flex-col gap-6">
      <section
        data-widget="calls_pace"
        className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm"
      >
        <h2 className="text-[1.2rem] font-semibold text-text-primary">Calls against 3 a day</h2>
        <div data-card-body className="min-w-0 overflow-hidden">
          <CallsPace today={today} />
        </div>
      </section>

      <section
        data-widget="open_deals"
        className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm"
      >
        <h2 className="text-[1.2rem] font-semibold text-text-primary">Open deals</h2>
        <div data-card-body className="min-w-0 overflow-hidden">
          <OpenDeals today={today} onOpenBusiness={setOpenBusinessId} />
        </div>
      </section>

      <WidgetColumn
        widgets={remaining}
        titles={titles}
        onOpenBusiness={setOpenBusinessId}
      />

      <LeadDetail
        business={openBusiness ?? null}
        open={openBusinessId !== null}
        onOpenChange={(open) => {
          if (!open) setOpenBusinessId(null)
        }}
      />
    </div>
  )
}

// Today is two columns from md up: the call list and the gone quiet card in the
// left column, the due list on the right, then the review inbox full width under
// both. On a phone the columns stack in the reading order: calls, gone quiet,
// tasks, inbox. The Lead sheet is mounted once, outside the grid.
function TodayColumn({ today }: { today: Date }) {
  const [openLeadId, setOpenLeadId] = useState<string | null>(null)
  const { data: openLead } = useBusiness(openLeadId)

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm">
            <CallList today={today} onOpenLead={setOpenLeadId} />
          </section>

          <section className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm">
            <GoneQuietCard onOpenLead={setOpenLeadId} />
          </section>
        </div>

        <section className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm">
          <DueOrOverdue />
        </section>

        <section className="min-w-0 rounded-lg border border-border-subtle bg-warmwhite p-4 shadow-sm md:col-span-2">
          <h2 className="text-[1.2rem] font-semibold text-text-primary">Review inbox</h2>
          <ReviewInboxWidget />
        </section>
      </div>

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
        <p data-testid="dashboard-date" className="text-sm text-text-secondary">
          {denverLongDate.format(today)}
        </p>
      </header>

      <DashboardTabs active={active} onChange={selectTab} />

      {active !== 'finances' && <GateStrip today={today} />}

      {active === 'today' && <TodayColumn today={today} />}
      {active === 'sales' && <SalesColumn today={today} titles={titles} />}
      {active === 'finances' && <WidgetColumn widgets={FINANCES_WIDGETS} titles={titles} />}
    </div>
  )
}
