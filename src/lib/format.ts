import { nationalDigits } from './phone'

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(amount)
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(date))
}

// A timestamp with its time of day, shown in the local zone.
export function formatDateTime(value: string | Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

const dateOnlyFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

/**
 * Format a date-only column (YYYY-MM-DD) without a time-zone shift. The value
 * carries no time of day, so the parts are read directly and formatted as UTC.
 * Blank or unparseable input renders as blank.
 */
export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return ''
  return dateOnlyFormat.format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))),
  )
}

function dateParts(value: string | null | undefined): [number, number, number] | null {
  if (!value) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function numericDay(year: number, month: number, day: number): number {
  return year * 10000 + month * 100 + day
}

/**
 * True only when a date-only value is earlier than today's local calendar date.
 * Never parses the value as an instant, so a Mountain evening stays the same day.
 */
export function isDateOnlyOverdue(
  value: string | null | undefined,
  today = new Date(),
): boolean {
  const parts = dateParts(value)
  if (!parts) return false
  const valueDay = numericDay(parts[0], parts[1], parts[2])
  const todayDay = numericDay(today.getFullYear(), today.getMonth() + 1, today.getDate())
  return valueDay < todayDay
}

/**
 * Whole days from today's local calendar date to a date-only value: positive
 * ahead, negative behind, 0 on the day. Both sides are reduced to calendar
 * parts first, so the answer does not change with the browser's time zone.
 */
export function daysBetweenDateOnly(
  value: string | null | undefined,
  today = new Date(),
): number | null {
  const parts = dateParts(value)
  if (!parts) return null
  const valueUtc = Date.UTC(parts[0], parts[1] - 1, parts[2])
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((valueUtc - todayUtc) / 86_400_000)
}

export function formatScore(score: number): string {
  return `${score}/5`
}

/**
 * Format a US phone number as (AAA) BBB-CCCC.
 * Uses the same digit rule as toE164. A trailing extension is kept for display.
 * Returns the original string unchanged when it isn't a recognizable
 * 10-digit US number, so unusual entries are never mangled.
 */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return ''

  // Split off a trailing extension (e.g. "x12", "ext. 5") to preserve it.
  const extMatch = phone.match(/\s*(?:x|ext\.?|extension)\s*\d+\s*$/i)
  const ext = extMatch ? ` ${extMatch[0].trim()}` : ''
  const main = ext ? phone.slice(0, extMatch!.index).trim() : phone
  const digits = nationalDigits(main)

  if (!digits) return phone
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}${ext}`
}
