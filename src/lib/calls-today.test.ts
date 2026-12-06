import { describe, expect, it } from 'vitest'

import {
  CALLS_DUE_PER_DAY,
  CALLS_STATE_LABEL,
  callsAriaLabel,
  callsCardClass,
  callsState,
  denverDayKey,
  denverDayWindow,
  denverWeekday,
} from './calls-today'

// Noon in Denver, so the Denver date and the instant agree on purpose.
const MONDAY = new Date('2026-12-07T12:00:00-07:00')
const SUNDAY = new Date('2026-12-06T12:00:00-07:00')

describe('denverDayWindow', () => {
  it('runs from Denver midnight to the next Denver midnight', () => {
    const window = denverDayWindow(new Date('2026-12-05T12:00:00-07:00'))
    expect(window).toEqual({
      from: '2026-12-05T07:00:00.000Z',
      to: '2026-12-06T07:00:00.000Z',
    })
  })

  it('keeps a 6pm Mountain call inside today though UTC is already tomorrow', () => {
    // 6pm Dec 5 in Denver is 01:00Z on Dec 6. The Denver day still owns it.
    const evening = new Date('2026-12-05T18:00:00-07:00')
    const window = denverDayWindow(evening)
    const callAt = new Date('2026-12-06T01:00:00Z').toISOString()

    expect(window.from).toBe('2026-12-05T07:00:00.000Z')
    expect(window.to).toBe('2026-12-06T07:00:00.000Z')
    expect(callAt >= window.from).toBe(true)
    expect(callAt < window.to).toBe(true)
  })

  it('follows daylight saving, so a summer day starts at 06:00Z', () => {
    expect(denverDayWindow(new Date('2026-06-01T12:00:00-06:00')).from).toBe(
      '2026-06-01T06:00:00.000Z',
    )
  })
})

describe('denverDayKey', () => {
  it('names the Denver calendar day, not the UTC one', () => {
    expect(denverDayKey(new Date('2026-12-05T18:00:00-07:00'))).toBe('2026-12-05')
    expect(denverDayKey(new Date('2026-12-06T01:00:00Z'))).toBe('2026-12-05')
  })
})

describe('denverWeekday', () => {
  it('reads Sunday as 0 and Monday as 1 on the Denver calendar', () => {
    expect(denverWeekday(SUNDAY)).toBe(0)
    expect(denverWeekday(MONDAY)).toBe(1)
    expect(denverWeekday(new Date('2026-12-05T12:00:00-07:00'))).toBe(6)
  })
})

describe('callsState', () => {
  it('is behind at 0 and 1 calls on a weekday', () => {
    expect(callsState(0, MONDAY)).toBe('behind')
    expect(callsState(1, MONDAY)).toBe('behind')
  })

  it('is close at 2 calls on a weekday', () => {
    expect(callsState(2, MONDAY)).toBe('close')
  })

  it('is on pace at 3 or more calls on a weekday', () => {
    expect(callsState(3, MONDAY)).toBe('on-pace')
    expect(callsState(5, MONDAY)).toBe('on-pace')
  })

  it('is a rest day on Sunday whatever the count', () => {
    expect(callsState(0, SUNDAY)).toBe('rest')
    expect(callsState(2, SUNDAY)).toBe('rest')
    expect(callsState(3, SUNDAY)).toBe('rest')
  })
})

describe('calls labels', () => {
  it('names the pace in words for every state', () => {
    expect(CALLS_DUE_PER_DAY).toBe(3)
    expect(CALLS_STATE_LABEL.behind).toBe('Behind')
    expect(CALLS_STATE_LABEL.close).toBe('Close')
    expect(CALLS_STATE_LABEL['on-pace']).toBe('On pace')
    expect(CALLS_STATE_LABEL.rest).toBe('Rest day')
  })

  it('puts the count and the state in the status label, singular or plural', () => {
    expect(callsAriaLabel(1, 'behind')).toBe('1 call today, behind')
    expect(callsAriaLabel(0, 'behind')).toBe('0 calls today, behind')
    expect(callsAriaLabel(3, 'on-pace')).toBe('3 calls today, on pace')
    expect(callsAriaLabel(0, 'rest')).toBe('0 calls today, rest day')
  })

  it('paints red, yellow and green on a weekday and nothing on Sunday', () => {
    expect(callsCardClass('behind')).toContain('bg-signal-behind')
    expect(callsCardClass('close')).toContain('bg-signal-close')
    expect(callsCardClass('close')).toContain('text-signal-close-ink')
    expect(callsCardClass('on-pace')).toContain('bg-signal-onpace')
    expect(callsCardClass('rest')).not.toContain('bg-signal')
  })
})
