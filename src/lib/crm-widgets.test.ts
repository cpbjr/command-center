import { describe, expect, it } from 'vitest'
import {
  daysQuietLabel,
  formatMovementDate,
  movementWindow,
  sortStageBoard,
  stageBoardTotal,
  stageLabel,
} from './crm-widgets'
import { DEFAULT_LAYOUT, WIDGET_COMPONENTS } from './widgets'

describe('movementWindow', () => {
  it('starts the week on Denver Monday and ends at now', () => {
    const now = new Date('2026-12-03T12:00:00Z') // Thursday, 05:00 MST
    expect(movementWindow('week', now)).toEqual({
      from: '2026-11-30T07:00:00.000Z',
      to: '2026-12-03T12:00:00.000Z',
    })
  })

  it('starts the month at Denver midnight on the first', () => {
    const now = new Date('2026-12-03T12:00:00Z')
    expect(movementWindow('month', now)).toEqual({
      from: '2026-12-01T07:00:00.000Z',
      to: '2026-12-03T12:00:00.000Z',
    })
  })

  it('uses the Denver date when UTC is already the next day', () => {
    const now = new Date('2026-12-03T02:00:00Z') // 19:00 on Dec 2 in Denver
    expect(movementWindow('week', now).from).toBe('2026-11-30T07:00:00.000Z')
    expect(movementWindow('month', now).from).toBe('2026-12-01T07:00:00.000Z')
  })

  it('puts Sunday in the week that started the Monday before', () => {
    const now = new Date('2026-12-06T12:00:00Z') // Sunday
    expect(movementWindow('week', now).from).toBe('2026-11-30T07:00:00.000Z')
  })

  it('keeps Monday midnight in standard time across the spring change', () => {
    const now = new Date('2026-03-08T18:00:00Z') // Sunday after the change to MDT
    expect(movementWindow('week', now).from).toBe('2026-03-02T07:00:00.000Z')
  })

  it('keeps Monday midnight in standard time after the autumn change', () => {
    const now = new Date('2026-11-02T12:00:00Z') // Monday, MST again
    expect(movementWindow('week', now).from).toBe('2026-11-02T07:00:00.000Z')
  })
})

describe('stageLabel', () => {
  it('uses the shared stage vocabulary and falls back to raw text', () => {
    expect(stageLabel('new_prospect')).toBe('New Prospect')
    expect(stageLabel('relationship_ended')).toBe('Relationship Ended')
    expect(stageLabel('prospect')).toBe('prospect')
    expect(stageLabel(null)).toBe('')
  })
})

describe('sortStageBoard', () => {
  it('orders rows by pipeline stage and puts unknown stages last', () => {
    const sorted = sortStageBoard([
      { stage: 'client', company_count: 1 },
      { stage: 'zzz_old', company_count: 2 },
      { stage: 'identified', company_count: 3 },
      { stage: 'lead', company_count: 4 },
    ])
    expect(sorted.map((row) => row.stage)).toEqual([
      'identified',
      'lead',
      'client',
      'zzz_old',
    ])
  })

  it('does not mutate the rows it was given', () => {
    const rows = [
      { stage: 'client', company_count: 1 },
      { stage: 'lead', company_count: 2 },
    ]
    sortStageBoard(rows)
    expect(rows.map((row) => row.stage)).toEqual(['client', 'lead'])
  })

  it('adds the company counts', () => {
    expect(
      stageBoardTotal([
        { stage: 'lead', company_count: 2 },
        { stage: 'client', company_count: 3 },
      ]),
    ).toBe(5)
    expect(stageBoardTotal([])).toBe(0)
  })
})

describe('formatMovementDate', () => {
  it('prints the Denver calendar day, not the UTC one', () => {
    expect(formatMovementDate('2026-12-02T02:00:00Z')).toBe('Dec 1')
    expect(formatMovementDate('2026-12-02T15:00:00Z')).toBe('Dec 2')
  })
})

describe('daysQuietLabel', () => {
  it('says No touch for a company with no touch and counts days otherwise', () => {
    expect(daysQuietLabel(null)).toBe('No touch')
    expect(daysQuietLabel(1)).toBe('1 day')
    expect(daysQuietLabel(40)).toBe('40 days')
  })
})

describe('WIDGET_COMPONENTS', () => {
  it('maps the three CRM keys and every later card', () => {
    expect(WIDGET_COMPONENTS.stage_board).toBeTruthy()
    expect(WIDGET_COMPONENTS.stage_movement).toBeTruthy()
    expect(WIDGET_COMPONENTS.quiet_leads).toBeTruthy()
    // D4b wired cash and runway. D5 wired the last three placeholders, so every
    // key in the default layout now has a body and no card shows the
    // later-data line.
    expect(WIDGET_COMPONENTS.cash_runway).toBeTruthy()
    expect(WIDGET_COMPONENTS.today_tasks).toBeTruthy()
    expect(WIDGET_COMPONENTS.review_inbox).toBeTruthy()
    expect(WIDGET_COMPONENTS.bob_activity).toBeTruthy()
    for (const entry of DEFAULT_LAYOUT) {
      expect(WIDGET_COMPONENTS[entry.key]).toBeTruthy()
    }
  })
})
