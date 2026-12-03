// Row shapes and pure helpers for the two outreach widgets: weekly first
// touches and appointments booked. No React, no Supabase, no ambient clock, so
// every window and label the cards show can be unit tested.
//
// The figures themselves are defined once in SQL (wpa.f_weekly_outreach,
// wpa.f_appointments). This file shapes the eight-week window the cards ask
// for and the text they print against the targets.

import { denverDate } from './crm-widgets'

// wpa.f_weekly_outreach(from_date, to_date)
export interface WeeklyOutreachRow {
  week_start: string
  first_touches: number
  total_touches: number
  calls: number
}

// wpa.f_appointments(from_date, to_date)
export interface AppointmentsRow {
  week_start: string
  appointments: number
}

// wpa.dashboard_targets, read by every signed-in user. PostgREST can send a
// numeric as a number or as a string, so the value is widened here.
export interface DashboardTargetRow {
  key: string
  value: number | string
}

// The current week plus the seven weeks before it.
export const OUTREACH_WEEK_COUNT = 8

export const WEEKLY_FIRST_TOUCHES_TARGET_KEY = 'weekly_first_touches'
export const WEEKLY_APPOINTMENTS_TARGET_KEY = 'weekly_appointments'
export const WEEKLY_CALLS_TARGET_KEY = 'weekly_calls'

// Plan v3 is three calls on each weekday, so a full week is 15. Pace to date
// counts the weekdays already elapsed, not the whole week.
export const CALLS_PER_WEEKDAY = 3

const DAY_MS = 24 * 60 * 60 * 1000

// A date in Denver local time as YYYY-MM-DD, ready for a date argument.
function formatNaiveDate(naiveMs: number): string {
  return new Date(naiveMs).toISOString().slice(0, 10)
}

// The window both cards ask for: the Monday seven weeks back through today,
// both as Denver calendar dates. The functions return one row per Monday, so
// the card always gets eight weeks even when some of them are empty.
export function outreachWindow(now: Date = new Date()): { from: string; to: string } {
  const { year, month, day } = denverDate(now)
  const todayNaive = Date.UTC(year, month - 1, day)
  // getUTCDay: 0 is Sunday, so Monday is 1 and Sunday sits 6 days back.
  const weekday = new Date(todayNaive).getUTCDay()
  const mondayNaive = todayNaive - ((weekday + 6) % 7) * DAY_MS
  const firstNaive = mondayNaive - (OUTREACH_WEEK_COUNT - 1) * 7 * DAY_MS

  return { from: formatNaiveDate(firstNaive), to: formatNaiveDate(todayNaive) }
}

const weekLabelFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
})

// "Jan 20" for a week_start date. The SQL date has no time, so it is read at
// UTC midnight and printed in UTC to keep the calendar day it names.
export function formatWeekStart(weekStart: string): string {
  return weekLabelFormat.format(new Date(`${weekStart}T00:00:00Z`))
}

// Weekdays already elapsed in the current Denver week: Monday is 1 through
// Friday 5, and Saturday and Sunday stay at 5 so the pace never passes the
// full week.
export function weekdaysElapsed(now: Date = new Date()): number {
  const { year, month, day } = denverDate(now)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const mondayIndex = (weekday + 6) % 7
  return Math.min(mondayIndex + 1, 5)
}

// Calls that should have happened by now. Wednesday night is three weekdays at
// three calls, so 9, not the full-week 15.
export function callsPaceToDate(now: Date = new Date()): number {
  return weekdaysElapsed(now) * CALLS_PER_WEEKDAY
}

// The current Denver Monday as YYYY-MM-DD, so a card can find this week's row.
export function currentWeekStart(now: Date = new Date()): string {
  const { year, month, day } = denverDate(now)
  const todayNaive = Date.UTC(year, month - 1, day)
  const weekday = new Date(todayNaive).getUTCDay()
  const mondayNaive = todayNaive - ((weekday + 6) % 7) * DAY_MS
  return formatNaiveDate(mondayNaive)
}

// "6 of 9 due today" for the line under the calls bar. The two counts are the
// whole message, so there is no singular form and no comma.
export function callsPaceLabel(calls: number, pace: number): string {
  return `${calls} of ${pace} due today`
}

// How much of the pace to date is done, as a whole percent for the bar width.
// Calls past the pace stop at 100. A pace of 0 has nothing to fill, so the
// track stays empty instead of dividing by zero.
export function callsFillPercent(calls: number, pace: number): number {
  if (pace <= 0) return 0
  return Math.min(100, Math.round((calls / pace) * 100))
}

// Newest week first, so the current week sits at the top of the table.
export function weeksNewestFirst<T extends { week_start: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.week_start.localeCompare(a.week_start))
}

// The target for one key, or null when the row is missing or not a number.
export function targetValue(rows: DashboardTargetRow[], key: string): number | null {
  const row = rows.find((entry) => entry.key === key)
  if (!row) return null
  const value = Number(row.value)
  return Number.isFinite(value) ? value : null
}

// Over, under or level, as words. A missing target says so instead of
// comparing against zero.
export function targetComparison(value: number, target: number | null): string {
  if (target === null) return 'No target set'
  const difference = value - target
  if (difference > 0) return difference === 1 ? '1 over target' : `${difference} over target`
  if (difference < 0) return difference === -1 ? '1 under target' : `${difference * -1} under target`
  return 'On target'
}

// A table with only zero weeks is "No data yet", the same empty state the CRM
// cards use.
export function hasOutreach(rows: WeeklyOutreachRow[]): boolean {
  return rows.some((row) => row.total_touches > 0)
}

export function hasAppointments(rows: AppointmentsRow[]): boolean {
  return rows.some((row) => row.appointments > 0)
}
