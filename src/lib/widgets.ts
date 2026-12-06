// The dashboard widget registry: keys, states, row shapes, and the default
// layout for a user with no saved rows.
//
// Titles, sizes, data sources and agent descriptions live in the database
// table wpa.dashboard_widget_catalog (v2 item 5), so this file stays a key
// list, the default order, and the map from a key to its card body.
//
// The card bodies are lazy so importing the registry (the layout reducer and
// its tests do) never loads the data hooks or the Supabase client. A body is
// fetched when its card first renders.

import { lazy } from 'react'
import type { ComponentType } from 'react'

export type WidgetKey =
  | 'today_tasks'
  | 'review_inbox'
  | 'stage_board'
  | 'weekly_outreach'
  | 'appointments'
  | 'quiet_leads'
  | 'stage_movement'
  | 'mrr'
  | 'pnl'
  | 'cash_runway'
  | 'lead_sources'
  | 'sales_cycle'
  | 'pipeline_value'
  | 'expenses'
  | 'revenue_by_client'
  | 'hourly_rate'
  | 'overdue_invoices'
  | 'bob_activity'

export type WidgetState = 'shown' | 'hidden' | 'removed'

// wpa.dashboard_widget_catalog as the wpa client reads it. These tables are not
// in database.types.ts yet, so the row shapes are written by hand.
export interface DashboardWidgetCatalogRow {
  widget_key: string
  title: string
  size: string
  source: string
  agent_description: string
  requires_books: boolean
}

// wpa.dashboard_widgets as the wpa client reads it. user_id comes from the
// column default auth.uid(), so the client never sends it.
export interface DashboardWidgetRow {
  user_id: string
  widget_key: string
  state: WidgetState
  position: number
  updated_at: string
}

// The fields the layout logic needs from a saved row. buildLayout and the
// optimistic cache use this narrower shape.
export type SavedLayoutRow = Pick<DashboardWidgetRow, 'widget_key' | 'state' | 'position'>

export interface DefaultLayoutEntry {
  key: WidgetKey
  state: WidgetState
  position: number
}

// A first visit gets this: twelve shown in the order of Christopher's four
// questions (outreach pace, appointments, the sales cycle, then the money),
// six in the tray (hidden, not removed) so they are one click from the board.
// Monthly expenses sits on the board because it is now a single figure instead
// of a table. A saved layout still wins, so a reset is needed to see this order.
export const DEFAULT_LAYOUT: DefaultLayoutEntry[] = [
  { key: 'weekly_outreach', state: 'shown', position: 0 },
  { key: 'appointments', state: 'shown', position: 1 },
  { key: 'sales_cycle', state: 'shown', position: 2 },
  { key: 'stage_movement', state: 'shown', position: 3 },
  { key: 'stage_board', state: 'shown', position: 4 },
  { key: 'today_tasks', state: 'shown', position: 5 },
  { key: 'review_inbox', state: 'shown', position: 6 },
  { key: 'expenses', state: 'shown', position: 7 },
  { key: 'hourly_rate', state: 'shown', position: 8 },
  { key: 'pnl', state: 'shown', position: 9 },
  { key: 'mrr', state: 'shown', position: 10 },
  { key: 'cash_runway', state: 'shown', position: 11 },
  { key: 'quiet_leads', state: 'hidden', position: 0 },
  { key: 'lead_sources', state: 'hidden', position: 1 },
  { key: 'pipeline_value', state: 'hidden', position: 2 },
  { key: 'revenue_by_client', state: 'hidden', position: 3 },
  { key: 'overdue_invoices', state: 'hidden', position: 4 },
  { key: 'bob_activity', state: 'hidden', position: 5 },
]

// The props a card body accepts. Every widget may receive the shared lead
// opener, and one that does not use it simply ignores it. A body rendered with
// no opener (outside the Sales column) gets undefined and stays plain text.
export interface WidgetBodyProps {
  onOpenBusiness?: (businessId: string) => void
}

// A widget key to its card body. A key with no entry still renders: the card
// says its data arrives in a later card. D2 wired the three CRM widgets; D3a
// adds the two outreach widgets; D3b adds the three pipeline widgets; D4a adds
// profit and loss, expenses and MRR; D4b adds cash and runway, revenue by
// client, hourly rate and overdue invoices; D5 adds today's tasks, the review
// inbox and Bob activity.
export const WIDGET_COMPONENTS: Partial<Record<WidgetKey, ComponentType<WidgetBodyProps>>> = {
  today_tasks: lazy(() => import('@/components/dashboard/TodayTasksWidget')),
  review_inbox: lazy(() => import('@/components/dashboard/ReviewInboxWidget')),
  bob_activity: lazy(() => import('@/components/dashboard/BobActivityWidget')),
  stage_board: lazy(() => import('@/components/dashboard/StageBoardWidget')),
  stage_movement: lazy(() => import('@/components/dashboard/StageMovementWidget')),
  quiet_leads: lazy(() => import('@/components/dashboard/QuietLeadsWidget')),
  weekly_outreach: lazy(() => import('@/components/dashboard/WeeklyOutreachWidget')),
  appointments: lazy(() => import('@/components/dashboard/AppointmentsWidget')),
  lead_sources: lazy(() => import('@/components/dashboard/LeadSourcesWidget')),
  sales_cycle: lazy(() => import('@/components/dashboard/SalesCycleWidget')),
  pipeline_value: lazy(() => import('@/components/dashboard/PipelineValueWidget')),
  pnl: lazy(() => import('@/components/dashboard/PnlWidget')),
  expenses: lazy(() => import('@/components/dashboard/ExpensesWidget')),
  mrr: lazy(() => import('@/components/dashboard/MrrWidget')),
  cash_runway: lazy(() => import('@/components/dashboard/CashRunwayWidget')),
  revenue_by_client: lazy(() => import('@/components/dashboard/RevenueByClientWidget')),
  hourly_rate: lazy(() => import('@/components/dashboard/HourlyRateWidget')),
  overdue_invoices: lazy(() => import('@/components/dashboard/OverdueInvoicesWidget')),
}
