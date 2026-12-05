// One answer to "is this date-only value due today or already overdue?" for
// both the projects list and the tasks board. Compares calendar parts, never a
// parsed instant, so a Mountain evening on the due date still counts as due.
export function isDueOrOverdue(
  value: string | null | undefined,
  today = new Date(),
): boolean {
  if (!value) return false
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return false
  const valueDay = Number(match[1]) * 10000 + Number(match[2]) * 100 + Number(match[3])
  const todayDay =
    today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate()
  return valueDay <= todayDay
}

// The same calendar-parts comparison, named for a start date: a project is in
// progress when its start date is today or earlier.
export function isOnOrBeforeToday(
  value: string | null | undefined,
  today = new Date(),
): boolean {
  return isDueOrOverdue(value, today)
}

