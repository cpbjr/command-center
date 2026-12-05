// Pure maths for the three Sales numbers: the calls pace line, the under-10
// line and the two stop rules, plus the open-deals rows. No React, no Supabase,
// no ambient clock, so every figure the Sales tab prints can be unit tested.
//
// The activity and business rows are read by use-sales.ts. Everything here
// shapes and counts what that hook returns.

import { denverDate, stageLabel } from './crm-widgets'
import { CALLS_PER_WEEKDAY, weekdaysElapsed } from './outreach-widgets'

const DAY_MS = 24 * 60 * 60 * 1000

export const CALLS_WEEK_TARGET = 5 * CALLS_PER_WEEKDAY
export const UNDER_TEN_LINE = 10
export const STOP_TOUCH_LIMIT = 60
export const STOP_CONVERSATION_LIMIT = 15

// Touches are attempts to reach a person. Conversations are the times a person
// actually answered or met.
export const TOUCH_TYPES = ['call', 'email', 'text'] as const
export const CONVERSATION_TYPES = ['meeting', 'appointment'] as const

// wpa.wpa_activity, the two columns the aggregates need.
export interface SalesActivityRow {
  business_id: string
  type: string
}

// One business's all-time activity, rolled up.
export interface SalesAggregateRow {
  businessId: string
  touches: number
  conversations: number
  isClient: boolean
}

export interface StopRuleCounts {
  touchesNoConversation: number
  conversationsNoClose: number
}

// wpa.wpa_businesses rows that can sit on the open-deals table.
export interface OpenDealBusinessRow {
  id: string
  name: string
  lifecycle_stage: string
  stage_changed_at: string | null
  est_monthly_value: number | null
}

// A deal is a business nobody has closed yet that carries a proposed monthly
// value. A client and a dropped business are not open deals, even with a value.
export const OPEN_DEAL_STAGES = ['new_prospect', 'lead'] as const

// wpa.wpa_activity rows of type action, for the next-action column.
export interface OpenDealActionRow {
  business_id: string
  summary: string
  occurred_at: string
}

export interface OpenDealRow {
  businessId: string
  name: string
  stage: string
  days: number | null
  daysLabel: string
  value: number
  valueLabel: string
  nextAction: string
}

// Mondays to Fridays, three calls each. Saturday and Sunday stay at the Friday
// figure, so a weekend day never raises the pace past 15.
export function paceDueToday(today: Date = new Date()): number {
  return weekdaysElapsed(today) * CALLS_PER_WEEKDAY
}

export function callsPaceLabel(calls: number, due: number): string {
  return `${calls} of ${due} due today`
}

export function underTenLabel(callsThisWeek: number): string {
  return callsThisWeek < UNDER_TEN_LINE ? 'Under 10 this week' : '10 or more this week'
}

// One row per business, counted over the whole activity history. A type the
// pipeline added later is neither a touch nor a conversation.
export function aggregateActivity(
  rows: SalesActivityRow[],
  clientIds: Iterable<string>,
): SalesAggregateRow[] {
  const clients = new Set(clientIds)
  const totals = new Map<string, { touches: number; conversations: number }>()

  for (const row of rows) {
    const entry = totals.get(row.business_id) ?? { touches: 0, conversations: 0 }
    if ((TOUCH_TYPES as readonly string[]).includes(row.type)) entry.touches += 1
    if ((CONVERSATION_TYPES as readonly string[]).includes(row.type)) entry.conversations += 1
    totals.set(row.business_id, entry)
  }

  return [...totals.entries()].map(([businessId, counts]) => ({
    businessId,
    touches: counts.touches,
    conversations: counts.conversations,
    isClient: clients.has(businessId),
  }))
}

// Both rules print a number, never a name. A client is excluded from the
// fifteen-conversation rule because that business did close.
export function stopRuleCounts(rows: SalesAggregateRow[]): StopRuleCounts {
  let touchesNoConversation = 0
  let conversationsNoClose = 0

  for (const row of rows) {
    if (row.touches >= STOP_TOUCH_LIMIT && row.conversations === 0) {
      touchesNoConversation += 1
    }
    if (!row.isClient && row.conversations >= STOP_CONVERSATION_LIMIT) {
      conversationsNoClose += 1
    }
  }

  return { touchesNoConversation, conversationsNoClose }
}

// Denver calendar days as a whole number, so a timestamp at 19:00 local does
// not count as tomorrow.
function denverDayNumber(instant: Date): number {
  const { year, month, day } = denverDate(instant)
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS)
}

// Whole Denver days since the stage moved. A missing or unreadable date is
// null, never 0.
export function daysInStage(stageChangedAt: string | null, today: Date = new Date()): number | null {
  if (!stageChangedAt) return null
  const changed = new Date(stageChangedAt)
  if (Number.isNaN(changed.getTime())) return null
  return Math.max(0, denverDayNumber(today) - denverDayNumber(changed))
}

export function daysInStageLabel(days: number | null): string {
  if (days === null) return 'No date'
  return days === 1 ? '1 day' : `${days} days`
}

const dealValueFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

// A proposed monthly value as whole dollars with a comma: $230/mo, $1,050/mo.
// The cents are cut off, never rounded, so 65 never reads as 70 and no label
// ever prints a decimal point. A deal value is above zero before it gets here.
export function formatDealValue(value: number): string {
  const sign = value < 0 ? '-' : ''
  return `${sign}$${dealValueFormat.format(Math.trunc(Math.abs(value)))}/mo`
}

function latestActionFor(businessId: string, actions: OpenDealActionRow[]): string {
  let latest: OpenDealActionRow | null = null
  for (const action of actions) {
    if (action.business_id !== businessId) continue
    if (latest === null || action.occurred_at > latest.occurred_at) latest = action
  }
  const summary = latest?.summary?.trim()
  return summary ? summary : 'None'
}

// A value above zero is the whole test for a deal. A zero and a null are not
// proposals, so neither business belongs on the card.
function isDealValue(value: number | null): boolean {
  return value !== null && value > 0
}

// A deal is an open-stage business somebody has put a number on. Highest
// proposed value first, then most days in stage, then name. A business with no
// stage date sorts last and reads "No date". The next action is the latest
// action row, or "None" when the business has none.
export function buildOpenDeals(
  businesses: OpenDealBusinessRow[],
  actions: OpenDealActionRow[],
  today: Date = new Date(),
): OpenDealRow[] {
  const stages: readonly string[] = OPEN_DEAL_STAGES

  const rows = businesses
    .filter(
      (business) =>
        stages.includes(business.lifecycle_stage) && isDealValue(business.est_monthly_value),
    )
    .map((business) => {
      const days = daysInStage(business.stage_changed_at, today)
      const value = business.est_monthly_value ?? 0
      return {
        businessId: business.id,
        name: business.name,
        stage: stageLabel(business.lifecycle_stage),
        days,
        daysLabel: daysInStageLabel(days),
        value,
        valueLabel: formatDealValue(value),
        nextAction: latestActionFor(business.id, actions),
      }
    })

  return rows.sort((a, b) => {
    if (a.value !== b.value) return b.value - a.value
    if (a.days === null && b.days === null) return a.name.localeCompare(b.name)
    if (a.days === null) return 1
    if (b.days === null) return -1
    if (a.days !== b.days) return b.days - a.days
    return a.name.localeCompare(b.name)
  })
}
