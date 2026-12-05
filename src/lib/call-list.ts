import { daysBetweenDateOnly } from './format'

// Pure selection and reason text for the Today call list. No React, no
// Supabase, no ambient clock, so the ordering and the labels are unit tested.
//
// Rule: a lead is callable when it has a non-blank phone and no activity row in
// the last 14 days. Never-touched leads come first, then the oldest last touch,
// then the oldest created_at. Three at most.

export interface CallCandidate {
  id: string
  name: string
  phone: string | null
  createdAt: string | null
  lastTouchedOn: string | null
}

export const CALL_LIST_LIMIT = 3
export const CALL_TOUCH_WINDOW_DAYS = 14
export const NO_CALLS_TODAY = 'No calls today'

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const denverFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Denver',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function denverParts(today: Date): [number, number, number] {
  const parts = denverFormat.formatToParts(today)
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  return [value('year'), value('month'), value('day')]
}

// A Date whose local parts are Denver's, so daysBetweenDateOnly counts Denver
// days no matter the browser zone.
function denverCalendarDate(today: Date): Date {
  const [year, month, day] = denverParts(today)
  return new Date(year, month - 1, day)
}

/** The Denver date key (YYYY-MM-DD) for a query key or a date-only read. */
export function denverDateKey(today: Date): string {
  const [year, month, day] = denverParts(today)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// Days since a past date-only value, positive. Null when the value cannot be
// read as a date.
function daysAgo(value: string | null | undefined, today: Date): number | null {
  const days = daysBetweenDateOnly(value, today)
  return days === null ? null : -days
}

// "Mar 9" from an ISO date or timestamp, with no year.
function monthDayOnly(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return ''
  return `${MONTHS[Number(match[2]) - 1]} ${Number(match[3])}`
}

export function pickCalls(
  leads: CallCandidate[],
  today: Date = new Date(),
  limit: number = CALL_LIST_LIMIT,
): CallCandidate[] {
  const denverToday = denverCalendarDate(today)

  const callable = leads
    .filter((lead) => Boolean(lead.phone?.trim()))
    .filter((lead) => {
      if (!lead.lastTouchedOn) return true
      const ago = daysAgo(lead.lastTouchedOn, denverToday)
      // A touch that cannot be read is treated as no touch.
      return ago === null || ago >= CALL_TOUCH_WINDOW_DAYS
    })

  callable.sort((a, b) => {
    const aNever = !a.lastTouchedOn
    const bNever = !b.lastTouchedOn
    if (aNever !== bNever) return aNever ? -1 : 1

    if (!aNever && !bNever) {
      const byTouch = a.lastTouchedOn!.localeCompare(b.lastTouchedOn!)
      if (byTouch !== 0) return byTouch
    }

    return (a.createdAt ?? '9999-12-31').localeCompare(b.createdAt ?? '9999-12-31')
  })

  return callable.slice(0, limit)
}

export function callReason(
  lastTouchedOn: string | null | undefined,
  createdAt: string | null | undefined,
  today: Date = new Date(),
): string {
  const denverToday = denverCalendarDate(today)
  const touchDays = lastTouchedOn ? daysBetweenDateOnly(lastTouchedOn, denverToday) : null

  if (lastTouchedOn && touchDays !== null) {
    return `Last touch ${monthDayOnly(lastTouchedOn)}, ${Math.abs(touchDays)}d ago`
  }

  const createdDays = createdAt ? daysBetweenDateOnly(createdAt, denverToday) : null
  if (createdDays === null) return 'Never contacted'
  return `Never contacted, added ${Math.abs(createdDays)}d ago`
}
