import type { WidgetKey } from './widgets'

// The three dashboard tabs are a code-side map. The catalog has no tab column,
// so this file is the only place a widget is assigned to a tab.

export const TABS = ['today', 'sales', 'finances'] as const
export type DashboardTab = (typeof TABS)[number]

export const TAB_LABELS: Record<DashboardTab, string> = {
  today: 'Today',
  sales: 'Sales',
  finances: 'Finances',
}

/** Missing or unknown values land on Today. */
export function parseTab(value: string | null | undefined): DashboardTab {
  return value === 'sales' || value === 'finances' || value === 'today' ? value : 'today'
}

// Every registry key belongs to exactly one tab, so a widget can never be
// orphaned. The today keys are rendered by the Today tab's own content.
const TAB_FOR_WIDGET: Record<WidgetKey, DashboardTab> = {
  today_tasks: 'today',
  review_inbox: 'today',

  weekly_outreach: 'sales',
  appointments: 'sales',
  sales_cycle: 'sales',
  stage_movement: 'sales',
  stage_board: 'sales',
  pipeline_value: 'sales',
  lead_sources: 'sales',
  quiet_leads: 'sales',
  bob_activity: 'sales',

  expenses: 'finances',
  mrr: 'finances',
  pnl: 'finances',
  cash_runway: 'finances',
  hourly_rate: 'finances',
  revenue_by_client: 'finances',
  overdue_invoices: 'finances',
}

export function tabForWidget(key: WidgetKey): DashboardTab {
  return TAB_FOR_WIDGET[key]
}

export const TODAY_WIDGETS: WidgetKey[] = ['today_tasks', 'review_inbox']

// Recipe order. The Today keys are not here: that tab renders its own content.
export const SALES_WIDGETS: WidgetKey[] = [
  'weekly_outreach',
  'appointments',
  'sales_cycle',
  'stage_movement',
  'stage_board',
  'pipeline_value',
  'lead_sources',
  'quiet_leads',
  'bob_activity',
]

// Hourly rate, revenue by client and overdue invoices stay off the dashboard,
// so they are not in this column even though they map to the tab.
export const FINANCES_WIDGETS: WidgetKey[] = ['expenses', 'mrr', 'pnl', 'cash_runway']
