import { describe, expect, it } from 'vitest'
import {
  aggregateActivity,
  buildOpenDeals,
  callsPaceLabel,
  formatDealValue,
  paceDueToday,
  stopRuleCounts,
  underTenLabel,
} from './sales'
import type {
  OpenDealActionRow,
  OpenDealBusinessRow,
  SalesActivityRow,
  SalesAggregateRow,
} from './sales'

// Denver noon on each day of the week that starts Monday 2026-11-30.
const MONDAY = new Date('2026-11-30T19:00:00Z')
const TUESDAY = new Date('2026-12-01T19:00:00Z')
const WEDNESDAY = new Date('2026-12-02T19:00:00Z')
const THURSDAY = new Date('2026-12-03T19:00:00Z')
const FRIDAY = new Date('2026-12-04T19:00:00Z')
const SATURDAY = new Date('2026-12-05T19:00:00Z')
const SUNDAY = new Date('2026-12-06T19:00:00Z')

function aggregate(
  businessId: string,
  touches: number,
  conversations: number,
  isClient = false,
): SalesAggregateRow {
  return { businessId, touches, conversations, isClient }
}

describe('paceDueToday', () => {
  it('is three calls on the first weekday and fifteen by Friday', () => {
    expect(paceDueToday(MONDAY)).toBe(3)
    expect(paceDueToday(TUESDAY)).toBe(6)
    expect(paceDueToday(WEDNESDAY)).toBe(9)
    expect(paceDueToday(THURSDAY)).toBe(12)
    expect(paceDueToday(FRIDAY)).toBe(15)
  })

  it('holds at fifteen on Saturday and Sunday, a weekend day does not raise it', () => {
    expect(paceDueToday(SATURDAY)).toBe(15)
    expect(paceDueToday(SUNDAY)).toBe(15)
  })

  it('never passes the full week of fifteen', () => {
    for (let day = 0; day < 14; day += 1) {
      const instant = new Date(MONDAY.getTime() + day * 24 * 60 * 60 * 1000)
      expect(paceDueToday(instant)).toBeLessThanOrEqual(15)
      expect(paceDueToday(instant)).toBeGreaterThanOrEqual(3)
    }
  })

  it('reads the Denver calendar when UTC has already rolled to Tuesday', () => {
    // 2026-12-01 02:00 UTC is 19:00 on Monday 2026-11-30 in Denver.
    expect(paceDueToday(new Date('2026-12-01T02:00:00Z'))).toBe(3)
  })
})

describe('callsPaceLabel', () => {
  it('prints calls against the pace due today at zero, below, at and above', () => {
    expect(callsPaceLabel(0, 3)).toBe('0 of 3 due today')
    expect(callsPaceLabel(2, 3)).toBe('2 of 3 due today')
    expect(callsPaceLabel(3, 3)).toBe('3 of 3 due today')
    expect(callsPaceLabel(5, 3)).toBe('5 of 3 due today')
  })
})

describe('underTenLabel', () => {
  it('says under ten below the line and ten or more at and above it', () => {
    expect(underTenLabel(0)).toBe('Under 10 this week')
    expect(underTenLabel(9)).toBe('Under 10 this week')
    expect(underTenLabel(10)).toBe('10 or more this week')
    expect(underTenLabel(11)).toBe('10 or more this week')
  })
})

describe('stopRuleCounts', () => {
  it('stops a business at sixty touches only when it has no conversation', () => {
    expect(stopRuleCounts([aggregate('a', 59, 0)]).touchesNoConversation).toBe(0)
    expect(stopRuleCounts([aggregate('a', 60, 0)]).touchesNoConversation).toBe(1)
    expect(stopRuleCounts([aggregate('a', 60, 1)]).touchesNoConversation).toBe(0)
  })

  it('stops a business at fifteen conversations only when it is not a client', () => {
    expect(stopRuleCounts([aggregate('a', 0, 14)]).conversationsNoClose).toBe(0)
    expect(stopRuleCounts([aggregate('a', 0, 15)]).conversationsNoClose).toBe(1)
  })

  it('never lists a client in the fifteen-conversation rule', () => {
    const counts = stopRuleCounts([aggregate('a', 0, 40, true)])
    expect(counts.conversationsNoClose).toBe(0)
  })

  it('counts both rules independently and prints zero for no rows', () => {
    expect(stopRuleCounts([])).toEqual({
      touchesNoConversation: 0,
      conversationsNoClose: 0,
    })
    expect(
      stopRuleCounts([
        aggregate('a', 60, 0),
        aggregate('b', 70, 0),
        aggregate('c', 2, 15),
        aggregate('d', 2, 15, true),
      ]),
    ).toEqual({ touchesNoConversation: 2, conversationsNoClose: 1 })
  })
})

describe('aggregateActivity', () => {
  it('counts calls, email and text as touches and meetings and appointments as conversations', () => {
    const rows: SalesActivityRow[] = [
      { business_id: 'a', type: 'call' },
      { business_id: 'a', type: 'email' },
      { business_id: 'a', type: 'text' },
      { business_id: 'a', type: 'meeting' },
      { business_id: 'a', type: 'appointment' },
      { business_id: 'a', type: 'note' },
      { business_id: 'a', type: 'stage_change' },
      { business_id: 'a', type: 'action' },
      { business_id: 'b', type: 'call' },
    ]

    expect(aggregateActivity(rows, ['b'])).toEqual([
      { businessId: 'a', touches: 3, conversations: 2, isClient: false },
      { businessId: 'b', touches: 1, conversations: 0, isClient: true },
    ])
  })

  it('returns no rows for no activity', () => {
    expect(aggregateActivity([], [])).toEqual([])
  })
})

describe('buildOpenDeals', () => {
  const TODAY = new Date('2026-12-05T19:00:00Z') // Saturday, Denver noon

  const businesses: OpenDealBusinessRow[] = [
    {
      id: 'a',
      name: 'Ten day lead',
      lifecycle_stage: 'lead',
      stage_changed_at: '2026-11-25T18:00:00Z',
      est_monthly_value: 100,
    },
    {
      id: 'b',
      name: 'Undated lead',
      lifecycle_stage: 'new_prospect',
      stage_changed_at: null,
      est_monthly_value: 100,
    },
    {
      id: 'c',
      name: 'One day lead',
      lifecycle_stage: 'lead',
      stage_changed_at: '2026-12-04T18:00:00Z',
      est_monthly_value: 100,
    },
  ]

  const actions: OpenDealActionRow[] = [
    { business_id: 'a', summary: 'Older note', occurred_at: '2026-11-26T18:00:00Z' },
    { business_id: 'a', summary: 'Call back Friday', occurred_at: '2026-12-01T18:00:00Z' },
  ]

  it('orders the most days in stage first and an undated business last', () => {
    expect(buildOpenDeals(businesses, actions, TODAY).map((row) => row.name)).toEqual([
      'Ten day lead',
      'One day lead',
      'Undated lead',
    ])
  })

  it('reads days from the Denver calendar and says No date when the date is missing', () => {
    const rows = buildOpenDeals(businesses, actions, TODAY)
    expect(rows[0].days).toBe(10)
    expect(rows[0].daysLabel).toBe('10 days')
    expect(rows[1].days).toBe(1)
    expect(rows[1].daysLabel).toBe('1 day')
    expect(rows[2].days).toBeNull()
    expect(rows[2].daysLabel).toBe('No date')
  })

  it('uses the latest action row as the next action and None when there is none', () => {
    const rows = buildOpenDeals(businesses, actions, TODAY)
    expect(rows[0].nextAction).toBe('Call back Friday')
    expect(rows[1].nextAction).toBe('None')
    expect(rows[2].nextAction).toBe('None')
  })

  it('shows the stage as meta and returns no rows for no businesses', () => {
    const rows = buildOpenDeals(businesses, actions, TODAY)
    expect(rows[0].stage).toBe('Lead')
    expect(rows[2].stage).toBe('New Prospect')
    expect(buildOpenDeals([], [], TODAY)).toEqual([])
  })
})

function dealBusiness(
  overrides: Partial<OpenDealBusinessRow> & { id: string; name: string },
): OpenDealBusinessRow {
  return {
    lifecycle_stage: 'lead',
    stage_changed_at: null,
    est_monthly_value: null,
    ...overrides,
  }
}

describe('formatDealValue', () => {
  it('prints a whole dollar figure with a comma and no cents', () => {
    expect(formatDealValue(230)).toBe('$230/mo')
    expect(formatDealValue(1050)).toBe('$1,050/mo')
    expect(formatDealValue(65)).toBe('$65/mo')
    expect(formatDealValue(60)).toBe('$60/mo')
  })

  it('never rounds a figure up and never prints a decimal point', () => {
    expect(formatDealValue(65.9)).toBe('$65/mo')
    expect(formatDealValue(230.49)).toBe('$230/mo')
    expect(formatDealValue(1049.99)).toBe('$1,049/mo')
    expect(formatDealValue(1050)).not.toContain('.')
    expect(formatDealValue(65.9)).not.toContain('.')
  })
})

describe('buildOpenDeals: a deal needs a proposed value', () => {
  const TODAY = new Date('2026-12-05T19:00:00Z') // Saturday, Denver noon

  it('keeps a positive value and drops a zero and a null', () => {
    const rows = buildOpenDeals(
      [
        dealBusiness({ id: 'a', name: 'No value', est_monthly_value: null }),
        dealBusiness({ id: 'b', name: 'Zero value', est_monthly_value: 0 }),
        dealBusiness({ id: 'c', name: 'Some value', est_monthly_value: 230 }),
      ],
      [],
      TODAY,
    )

    expect(rows.map((row) => row.name)).toEqual(['Some value'])
    expect(rows[0].value).toBe(230)
    expect(rows[0].valueLabel).toBe('$230/mo')
  })

  it('drops a client and a dropped business even when they carry a value', () => {
    const rows = buildOpenDeals(
      [
        dealBusiness({ id: 'a', name: 'A client', lifecycle_stage: 'client', est_monthly_value: 230 }),
        dealBusiness({ id: 'b', name: 'A dropped one', lifecycle_stage: 'dropped', est_monthly_value: 100 }),
        dealBusiness({ id: 'c', name: 'A lead', lifecycle_stage: 'lead', est_monthly_value: 65 }),
        dealBusiness({ id: 'd', name: 'A prospect', lifecycle_stage: 'new_prospect', est_monthly_value: 60 }),
      ],
      [],
      TODAY,
    )

    expect(rows.map((row) => row.name)).toEqual(['A lead', 'A prospect'])
  })

  it('orders the four live rows by value: 230, 100, 65, 60', () => {
    const rows = buildOpenDeals(
      [
        dealBusiness({
          id: 'sol',
          name: 'SOL Bodywork & Therapeutic Massage',
          lifecycle_stage: 'lead',
          stage_changed_at: '2026-11-20T18:00:00Z',
          est_monthly_value: 60,
        }),
        dealBusiness({
          id: 'ace',
          name: 'Ace Automotive',
          lifecycle_stage: 'new_prospect',
          stage_changed_at: '2026-11-01T18:00:00Z',
          est_monthly_value: 0,
        }),
        dealBusiness({
          id: 'giesler',
          name: "Giesler's Auto Repair",
          lifecycle_stage: 'lead',
          stage_changed_at: '2026-11-30T18:00:00Z',
          est_monthly_value: 230,
        }),
        dealBusiness({
          id: 'banbury',
          name: 'BanBury - Maintenance',
          lifecycle_stage: 'lead',
          stage_changed_at: '2026-11-15T18:00:00Z',
          est_monthly_value: 100,
        }),
        dealBusiness({
          id: 'native',
          name: 'Native Landscape Services',
          lifecycle_stage: 'lead',
          stage_changed_at: '2026-11-10T18:00:00Z',
          est_monthly_value: 65,
        }),
        dealBusiness({ id: 'null', name: 'No value prospect', est_monthly_value: null }),
      ],
      [],
      TODAY,
    )

    expect(rows.map((row) => row.name)).toEqual([
      "Giesler's Auto Repair",
      'BanBury - Maintenance',
      'Native Landscape Services',
      'SOL Bodywork & Therapeutic Massage',
    ])
    expect(rows.map((row) => row.value)).toEqual([230, 100, 65, 60])
  })

  it('breaks an equal value by more days in stage, then by name', () => {
    const rows = buildOpenDeals(
      [
        // Two days in stage.
        dealBusiness({
          id: 'alpha',
          name: 'Alpha Lead',
          stage_changed_at: '2026-12-03T19:00:00Z',
          est_monthly_value: 100,
        }),
        // Five days in stage.
        dealBusiness({
          id: 'gamma',
          name: 'Gamma Lead',
          stage_changed_at: '2026-11-30T19:00:00Z',
          est_monthly_value: 100,
        }),
        dealBusiness({
          id: 'beta',
          name: 'Beta Lead',
          stage_changed_at: '2026-11-30T19:00:00Z',
          est_monthly_value: 100,
        }),
        dealBusiness({ id: 'undated', name: 'Aardvark Lead', est_monthly_value: 100 }),
      ],
      [],
      TODAY,
    )

    expect(rows.map((row) => row.name)).toEqual([
      'Beta Lead',
      'Gamma Lead',
      'Alpha Lead',
      'Aardvark Lead',
    ])
  })
})

