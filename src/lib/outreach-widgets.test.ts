import { describe, expect, it } from 'vitest'
import {
  WEEKLY_CALLS_TARGET_KEY,
  callsFillPercent,
  callsPaceLabel,
  callsPaceToDate,
  currentWeekStart,
  hasAppointments,
  hasOutreach,
  formatWeekStart,
  outreachWindow,
  targetComparison,
  targetValue,
  weekdaysElapsed,
  weeksNewestFirst,
} from './outreach-widgets'
import { WIDGET_COMPONENTS } from './widgets'

describe('outreachWindow', () => {
  it('starts on the Monday seven weeks back and ends today, both Denver dates', () => {
    const now = new Date('2026-12-03T12:00:00Z') // Thursday, 05:00 MST
    expect(outreachWindow(now)).toEqual({ from: '2026-10-12', to: '2026-12-03' })
  })

  it('keeps Sunday in the week that started the Monday before', () => {
    const now = new Date('2026-12-06T12:00:00Z') // Sunday
    expect(outreachWindow(now)).toEqual({ from: '2026-10-12', to: '2026-12-06' })
  })

  it('uses the Denver date when UTC is already the next day', () => {
    const now = new Date('2026-12-03T02:00:00Z') // 19:00 on Dec 2 in Denver
    expect(outreachWindow(now)).toEqual({ from: '2026-10-12', to: '2026-12-02' })
  })

  it('moves the window with the spring daylight change', () => {
    const now = new Date('2026-03-09T18:00:00Z') // Monday after the change
    expect(outreachWindow(now)).toEqual({ from: '2026-01-19', to: '2026-03-09' })
  })
})

describe('calls pace', () => {
  it('counts weekdays elapsed in the Denver week and caps the weekend', () => {
    expect(weekdaysElapsed(new Date('2026-11-30T12:00:00Z'))).toBe(1) // Monday
    expect(weekdaysElapsed(new Date('2026-12-02T12:00:00Z'))).toBe(3) // Wednesday
    expect(weekdaysElapsed(new Date('2026-12-04T12:00:00Z'))).toBe(5) // Friday
    expect(weekdaysElapsed(new Date('2026-12-05T12:00:00Z'))).toBe(5) // Saturday
    expect(weekdaysElapsed(new Date('2026-12-06T12:00:00Z'))).toBe(5) // Sunday
  })

  it('reads Wednesday night in Denver even when UTC has rolled over', () => {
    // 2026-12-03 02:00 UTC is 19:00 on Wednesday 2026-12-02 in Denver.
    expect(weekdaysElapsed(new Date('2026-12-03T02:00:00Z'))).toBe(3)
  })

  it('paces three calls per elapsed weekday, so Wednesday is 9 not 15', () => {
    expect(callsPaceToDate(new Date('2026-12-02T23:00:00Z'))).toBe(9)
    expect(callsPaceToDate(new Date('2026-11-30T12:00:00Z'))).toBe(3)
    expect(callsPaceToDate(new Date('2026-12-06T12:00:00Z'))).toBe(15)
  })

  it('names the current Denver Monday', () => {
    expect(currentWeekStart(new Date('2026-12-02T23:00:00Z'))).toBe('2026-11-30')
    expect(currentWeekStart(new Date('2026-12-06T12:00:00Z'))).toBe('2026-11-30')
    expect(currentWeekStart(new Date('2026-11-30T12:00:00Z'))).toBe('2026-11-30')
  })

  it('prints calls of the pace due today', () => {
    expect(callsPaceLabel(6, 9)).toBe('6 of 9 due today')
    expect(callsPaceLabel(1, 9)).toBe('1 of 9 due today')
    expect(callsPaceLabel(0, 3)).toBe('0 of 3 due today')
    expect(callsPaceLabel(12, 9)).toBe('12 of 9 due today')
  })

  it('uses the weekly_calls target key', () => {
    expect(WEEKLY_CALLS_TARGET_KEY).toBe('weekly_calls')
  })
})

describe('callsFillPercent', () => {
  it('fills calls over the pace, capped at 100', () => {
    expect(callsFillPercent(6, 9)).toBe(67)
    expect(callsFillPercent(9, 9)).toBe(100)
    expect(callsFillPercent(12, 9)).toBe(100)
  })

  it('is empty for no calls and for no pace', () => {
    expect(callsFillPercent(0, 9)).toBe(0)
    expect(callsFillPercent(4, 0)).toBe(0)
  })
})

describe('formatWeekStart', () => {
  it('prints the calendar day the SQL date names', () => {
    expect(formatWeekStart('2020-01-20')).toBe('Jan 20')
    expect(formatWeekStart('2026-12-07')).toBe('Dec 7')
  })
})

describe('targetValue', () => {
  it('reads a target sent as a number or as a string', () => {
    expect(targetValue([{ key: 'weekly_first_touches', value: 20 }], 'weekly_first_touches')).toBe(20)
    expect(targetValue([{ key: 'weekly_first_touches', value: '20' }], 'weekly_first_touches')).toBe(20)
  })

  it('says null when the key is missing or not a number', () => {
    expect(targetValue([], 'weekly_first_touches')).toBeNull()
    expect(targetValue([{ key: 'weekly_first_touches', value: 'many' }], 'weekly_first_touches')).toBeNull()
  })
})

describe('targetComparison', () => {
  it('spells out over, under and level in words', () => {
    expect(targetComparison(23, 20)).toBe('3 over target')
    expect(targetComparison(21, 20)).toBe('1 over target')
    expect(targetComparison(18, 20)).toBe('2 under target')
    expect(targetComparison(19, 20)).toBe('1 under target')
    expect(targetComparison(20, 20)).toBe('On target')
  })

  it('never compares against a missing target', () => {
    expect(targetComparison(0, null)).toBe('No target set')
  })
})

describe('weeksNewestFirst', () => {
  it('puts the current week first and leaves the rows alone', () => {
    const rows = [
      { week_start: '2026-11-23', appointments: 1 },
      { week_start: '2026-11-30', appointments: 2 },
      { week_start: '2026-11-16', appointments: 0 },
    ]
    expect(weeksNewestFirst(rows).map((row) => row.week_start)).toEqual([
      '2026-11-30',
      '2026-11-23',
      '2026-11-16',
    ])
    expect(rows[0].week_start).toBe('2026-11-23')
  })
})

describe('empty states', () => {
  it('treats a table of zero weeks as no data and one touch as data', () => {
    expect(hasOutreach([{ week_start: '2026-11-30', first_touches: 0, total_touches: 0, calls: 0 }])).toBe(
      false,
    )
    expect(hasOutreach([{ week_start: '2026-11-30', first_touches: 0, total_touches: 2, calls: 1 }])).toBe(
      true,
    )
    expect(hasAppointments([{ week_start: '2026-11-30', appointments: 0 }])).toBe(false)
    expect(hasAppointments([{ week_start: '2026-11-30', appointments: 1 }])).toBe(true)
  })
})

describe('WIDGET_COMPONENTS', () => {
  it('maps the two outreach keys', () => {
    expect(WIDGET_COMPONENTS.weekly_outreach).toBeTruthy()
    expect(WIDGET_COMPONENTS.appointments).toBeTruthy()
  })
})
