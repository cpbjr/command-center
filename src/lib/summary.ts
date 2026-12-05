/**
 * Display helpers for the human summary written by the nightly close-out.
 *
 * The summary is body text: it wraps and is never clamped on screen. The line
 * cap below is for the write side only (the close-out refuses a longer one),
 * so the display never hides text behind an ellipsis.
 */
export const SUMMARY_MAX_LINES = 3

/**
 * The text to render for a summary column. Trims surrounding whitespace and
 * falls back to an explicit empty state for null, undefined, blank or
 * whitespace-only values.
 */
export function summaryText(value: string | null | undefined): string {
  const trimmed = value?.trim()
  return trimmed ? trimmed : 'No summary yet'
}
