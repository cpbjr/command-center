import { describe, expect, it } from 'vitest'
import {
  hasAppointments,
  hasOutreach,
  formatWeekStart,
  outreachWindow,
  targetComparison,
  targetValue,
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
    expect(hasOutreach([{ week_start: '2026-11-30', first_touches: 0, total_touches: 0 }])).toBe(
      false,
    )
    expect(hasOutreach([{ week_start: '2026-11-30', first_touches: 0, total_touches: 2 }])).toBe(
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
