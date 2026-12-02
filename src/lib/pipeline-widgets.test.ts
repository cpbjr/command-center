import { describe, expect, it } from 'vitest'
import {
  NO_DATA,
  conversionShare,
  formatDays,
  formatEstimatedValue,
  hasLeadSources,
  hasPipelineValue,
  numericValue,
  pipelineCompaniesTotal,
  pipelineStageLabel,
  pipelineValueTotal,
  sortLeadSources,
  sortPipelineStages,
} from './pipeline-widgets'
import type { LeadSourceRow, PipelineValueRow } from './pipeline-widgets'

describe('numericValue', () => {
  it('widens a numeric string and keeps null as null', () => {
    expect(numericValue('12.5')).toBe(12.5)
    expect(numericValue(8)).toBe(8)
    expect(numericValue(null)).toBeNull()
    expect(numericValue(undefined)).toBeNull()
    expect(numericValue('')).toBeNull()
    expect(numericValue('nope')).toBeNull()
  })
})

describe('lead sources', () => {
  const rows: LeadSourceRow[] = [
    { source: 'Referral', companies: 3, clients: 1 },
    { source: 'Google', companies: 5, clients: 2 },
    { source: 'Flyer', companies: 3, clients: 0 },
  ]

  it('sorts the biggest source first, then by name', () => {
    expect(sortLeadSources(rows).map((row) => row.source)).toEqual([
      'Google',
      'Flyer',
      'Referral',
    ])
  })

  it('prints the client share as whole-percent text', () => {
    expect(conversionShare(rows[0])).toBe('33%')
    expect(conversionShare(rows[1])).toBe('40%')
    expect(conversionShare(rows[2])).toBe('0%')
    expect(conversionShare({ source: 'Empty', companies: 0, clients: 0 })).toBe('0%')
  })

  it('knows when there are no source rows', () => {
    expect(hasLeadSources(rows)).toBe(true)
    expect(hasLeadSources([])).toBe(false)
  })
})

describe('sales cycle formatting', () => {
  it('prints null as No data yet, not zero', () => {
    expect(formatDays(null)).toBe(NO_DATA)
    expect(formatDays(undefined)).toBe(NO_DATA)
  })

  it('rounds to one decimal and keeps singular days singular', () => {
    expect(formatDays(12)).toBe('12 days')
    expect(formatDays('8')).toBe('8 days')
    expect(formatDays(10.666)).toBe('10.7 days')
    expect(formatDays(1)).toBe('1 day')
    expect(formatDays(0)).toBe('0 days')
  })
})

describe('pipeline value', () => {
  const rows: PipelineValueRow[] = [
    { stage: 'lead', companies: 3, est_monthly_value: 1000 },
    { stage: 'identified', companies: 2, est_monthly_value: '2250' },
    { stage: 'new_prospect', companies: 1, est_monthly_value: null },
  ]

  it('orders the three open stages by pipeline position', () => {
    expect(sortPipelineStages(rows).map((row) => row.stage)).toEqual([
      'identified',
      'new_prospect',
      'lead',
    ])
    expect(
      sortPipelineStages([
        ...rows,
        { stage: 'client', companies: 1, est_monthly_value: null },
      ]).map((row) => row.stage),
    ).toEqual(['identified', 'new_prospect', 'lead', 'client'])
  })

  it('labels a stage through the one lifecycle vocabulary', () => {
    expect(pipelineStageLabel('identified')).toBe('Identified')
    expect(pipelineStageLabel('new_prospect')).toBe('New Prospect')
    expect(pipelineStageLabel('lead')).toBe('Lead')
  })

  it('totals companies and sums the stage values that are set', () => {
    expect(pipelineCompaniesTotal(rows)).toBe(6)
    expect(pipelineValueTotal(rows)).toBe(3250)
  })

  it('says null, not zero, when every stage value is null', () => {
    const empty = rows.map((row) => ({ ...row, est_monthly_value: null }))
    expect(pipelineValueTotal(empty)).toBeNull()
    expect(hasPipelineValue(empty)).toBe(false)
    expect(hasPipelineValue(rows)).toBe(true)
  })

  it('formats an estimate as dollars and a missing one as No data yet', () => {
    expect(formatEstimatedValue(2250)).toBe('$2,250')
    expect(formatEstimatedValue('1000')).toBe('$1,000')
    expect(formatEstimatedValue(null)).toBe(NO_DATA)
  })
})
