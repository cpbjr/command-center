// Row shapes and pure helpers for the three CRM widgets: stage board, stage
// movement and quiet leads. No React, no Supabase, no ambient clock, so every
// window and label the cards show can be unit tested.
//
// The figures themselves are defined once in SQL (wpa.v_stage_board,
// wpa.f_stage_movement, wpa.f_quiet_leads). This file only shapes and sorts
// what those return.

import { STAGE_LABELS } from './lifecycle'
import type { LifecycleStage } from './lifecycle'

// wpa.v_stage_board
export interface StageBoardRow {
  stage: string
  company_count: number
}

// wpa.f_stage_movement(from_ts, to_ts)
export interface StageMovementRow {
  business_id: string
  business_name: string
  from_stage: string | null
  to_stage: string
  changed_at: string
}

// wpa.f_quiet_leads(days)
export interface QuietLeadRow {
  business_id: string
  business_name: string
  stage: string
  last_touch: string | null
  days_quiet: number | null
}

export type MovementPeriod = 'week' | 'month'

export const MOVEMENT_PERIODS: { value: MovementPeriod; label: string }[] = [
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
]

export const QUIET_LEAD_DAY_OPTIONS = [7, 14, 30] as const
export const DEFAULT_QUIET_LEAD_DAYS = 14

const DENVER = 'America/Denver'
const DAY_MS = 24 * 60 * 60 * 1000

// Stage labels come from the one vocabulary file. A stage the app does not know
// (old data, a new enum value) is shown as its raw text instead of a blank.
export function stageLabel(stage: string | null): string {
  if (!stage) return ''
  return STAGE_LABELS[stage as LifecycleStage] ?? stage
}

const STAGE_ORDER = Object.keys(STAGE_LABELS) as LifecycleStage[]

// Pipeline order first (identified to relationship_ended), unknown stages after
// it by name, so the table reads the same way as the Leads page.
export function sortStageBoard(rows: StageBoardRow[]): StageBoardRow[] {
  function rank(stage: string): number {
    const index = STAGE_ORDER.indexOf(stage as LifecycleStage)
    return index === -1 ? STAGE_ORDER.length : index
  }
  return [...rows].sort((a, b) => {
    const byRank = rank(a.stage) - rank(b.stage)
    if (byRank !== 0) return byRank
    return a.stage.localeCompare(b.stage)
  })
}

export function stageBoardTotal(rows: StageBoardRow[]): number {
  return rows.reduce((sum, row) => sum + row.company_count, 0)
}

// Local calendar parts for an instant in Denver. Intl is the only timezone
// source available without a new dependency.
const denverParts = new Intl.DateTimeFormat('en-US', {
  timeZone: DENVER,
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function partValue(parts: Intl.DateTimeFormatPart[], type: string): number {
  const part = parts.find((entry) => entry.type === type)
  return Number(part?.value ?? '0')
}

// How far Denver is from UTC at this instant, in milliseconds. Positive east of
// UTC. Reads the wall clock Denver shows, priced as if it were UTC.
function denverOffsetMs(instantMs: number): number {
  const whole = Math.floor(instantMs / 1000) * 1000
  const parts = denverParts.formatToParts(new Date(whole))
  let hour = partValue(parts, 'hour')
  // Intl can report midnight as 24 with hour12 false.
  if (hour === 24) hour = 0
  const asUtc = Date.UTC(
    partValue(parts, 'year'),
    partValue(parts, 'month') - 1,
    partValue(parts, 'day'),
    hour,
    partValue(parts, 'minute'),
    partValue(parts, 'second'),
  )
  return asUtc - whole
}

// The instant at which Denver's wall clock reads this naive local time. Two
// passes settle the offset across a daylight-saving boundary.
export function denverNaiveToInstant(naiveMs: number): number {
  let guess = naiveMs - denverOffsetMs(naiveMs)
  guess = naiveMs - denverOffsetMs(guess)
  return guess
}

interface DenverDate {
  year: number
  month: number
  day: number
}

// The Denver calendar date of an instant, for cards that work in whole days
// (the outreach weeks) as well as for the movement window below.
export function denverDate(instant: Date): DenverDate {
  const parts = denverParts.formatToParts(instant)
  return {
    year: partValue(parts, 'year'),
    month: partValue(parts, 'month'),
    day: partValue(parts, 'day'),
  }
}

// The window a movement card asks for: Denver-local Monday midnight for the
// week, Denver-local first of the month for the month, both up to `now`.
// Returns ISO strings ready for the RPC arguments.
export function movementWindow(
  period: MovementPeriod,
  now: Date = new Date(),
): { from: string; to: string } {
  const { year, month, day } = denverDate(now)
  const todayNaive = Date.UTC(year, month - 1, day)

  let startNaive: number
  if (period === 'week') {
    // getUTCDay: 0 is Sunday, so Monday is 1 and Sunday sits 6 days back.
    const weekday = new Date(todayNaive).getUTCDay()
    startNaive = todayNaive - ((weekday + 6) % 7) * DAY_MS
  } else {
    startNaive = Date.UTC(year, month - 1, 1)
  }

  return {
    from: new Date(denverNaiveToInstant(startNaive)).toISOString(),
    to: now.toISOString(),
  }
}

const denverShortDate = new Intl.DateTimeFormat('en-US', {
  timeZone: DENVER,
  month: 'short',
  day: 'numeric',
})

// "Dec 2" in Denver time, so a move stamped 19:00 local on the 1st does not
// print as the 2nd.
export function formatMovementDate(iso: string): string {
  return denverShortDate.format(new Date(iso))
}

export function daysQuietLabel(days: number | null): string {
  if (days === null) return 'No touch'
  return days === 1 ? '1 day' : `${days} days`
}
