/**
 * Today's calendar date in the user's own time zone, as YYYY-MM-DD.
 *
 * `new Date().toISOString()` is UTC. At 5 PM Mountain time it already reports
 * tomorrow, so a task created in the evening defaulted to the next day's due
 * date (and "mark complete" stamped the next day). A due date is a calendar
 * day, not an instant, so it must be built from the local zone.
 */
export function localIsoDate(date: Date = new Date(), timeZone?: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  }).format(date)
}
