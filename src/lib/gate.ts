import { daysBetweenDateOnly } from './format'

// The gate date and its two figures. Days are counted on the Denver calendar,
// never the browser zone: a page open at 23:30 in Denver is still today there,
// even when UTC has already rolled to the next date.
export const GATE_DATE = '2027-03-31'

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

/** The first collected payment meets the gate. A contract or MRR does not. */
export function isGateMet(payingClients: number): boolean {
  return payingClients >= 1
}
