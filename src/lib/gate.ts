import { daysBetweenDateOnly } from './format'

// The gate date and its two figures. Days are counted on the Denver calendar,
// never the browser zone: a page open at 23:30 in Denver is still today there,
// even when UTC has already rolled to the next date.
export const GATE_DATE = '2027-03-31'

// The business plan that set the gate is dated 2026-11-30, so the ring counts
// the plan window from that day.
export const GATE_WINDOW_START = '2026-11-30'

const denverFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Denver',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

// A Date whose local calendar parts are Denver's, so daysBetweenDateOnly (which
// reads local parts) counts Denver days wherever the browser or runner lives.
function denverCalendarDate(today: Date): Date {
  const parts = denverFormat.formatToParts(today)
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  return new Date(value('year'), value('month') - 1, value('day'))
}

/** Denver calendar days left until the gate. 0 on the gate date, never negative. */
export function daysLeftToGate(today: Date = new Date()): number {
  const days = daysBetweenDateOnly(GATE_DATE, denverCalendarDate(today))
  if (days === null) return 0
  return Math.max(0, days)
}

// A date-only string as a local calendar date, so daysBetweenDateOnly reads the
// same parts it reads for every other date.
function dateOnlyCalendar(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/**
 * The share of the plan window that has passed, from 0 to 1. 0 is the plan
 * date, 1 is the Denver midnight that opens the gate date. Both ends clamp.
 */
export function gateProgress(today: Date = new Date()): number {
  const windowDays = daysBetweenDateOnly(GATE_DATE, dateOnlyCalendar(GATE_WINDOW_START))
  const daysLeft = daysBetweenDateOnly(GATE_DATE, denverCalendarDate(today))
  if (!windowDays || daysLeft === null) return 0
  const elapsed = windowDays - Math.max(0, daysLeft)
  return Math.min(1, Math.max(0, elapsed / windowDays))
}

/** The first collected payment meets the gate. A contract or MRR does not. */
export function isGateMet(payingClients: number): boolean {
  return payingClients >= 1
}
