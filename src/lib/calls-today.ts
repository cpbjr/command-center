// The calls card answers one question: how many calls were logged today on the
// Denver calendar, and is that ahead of the three-a-day pace. No React, no
// Supabase, no ambient clock, so the day window and the state are unit tested.
//
// The day is read as Denver calendar parts, the same rule src/lib/due.ts uses
// for a date-only value: a 6pm Mountain call is today even when UTC has already
// rolled to tomorrow.

import { denverDate, denverNaiveToInstant } from './crm-widgets'

const DAY_MS = 24 * 60 * 60 * 1000

export const CALLS_DUE_PER_DAY = 3

export type CallsState = 'behind' | 'close' | 'on-pace' | 'rest'

export const CALLS_STATE_LABEL: Record<CallsState, string> = {
  behind: 'Behind',
  close: 'Close',
  'on-pace': 'On pace',
  rest: 'Rest day',
}

/** The Denver calendar day as YYYY-MM-DD, for the query key. */
export function denverDayKey(instant: Date): string {
  const { year, month, day } = denverDate(instant)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Denver weekday of an instant: 0 is Sunday, 6 is Saturday. */
export function denverWeekday(instant: Date): number {
  const { year, month, day } = denverDate(instant)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

/**
 * The instants that bound one Denver calendar day: the Denver midnight that
 * opens it and the Denver midnight that closes it.
 */
export function denverDayWindow(instant: Date): { from: string; to: string } {
  const { year, month, day } = denverDate(instant)
  const start = Date.UTC(year, month - 1, day)
  return {
    from: new Date(denverNaiveToInstant(start)).toISOString(),
    to: new Date(denverNaiveToInstant(start + DAY_MS)).toISOString(),
  }
}

/**
 * The colour and the word for the card. Sunday is a rest day: no calls are due,
 * so the count is never judged, whatever it is.
 */
export function callsState(count: number, instant: Date): CallsState {
  if (denverWeekday(instant) === 0) return 'rest'
  if (count >= CALLS_DUE_PER_DAY) return 'on-pace'
  if (count === 2) return 'close'
  return 'behind'
}

/** The status label: the count and the state in words, never colour alone. */
export function callsAriaLabel(count: number, state: CallsState): string {
  const calls = count === 1 ? 'call' : 'calls'
  return `${count} ${calls} today, ${CALLS_STATE_LABEL[state].toLowerCase()}`
}

// Theme tokens only. Red and green carry white text, the yellow carries the
// pine ink because white fails contrast on it (2.2:1 against 6.3:1).
const CALLS_CARD_CLASS: Record<CallsState, string> = {
  behind: 'border-transparent bg-signal-behind text-white',
  close: 'border-transparent bg-signal-close text-signal-close-ink',
  'on-pace': 'border-transparent bg-signal-onpace text-white',
  rest: 'border-border-subtle bg-warmwhite text-text-primary',
}

export function callsCardClass(state: CallsState): string {
  return CALLS_CARD_CLASS[state]
}
