// Row shapes and pure helpers for the three pipeline widgets: lead sources,
// sales cycle and pipeline value. No React, no Supabase, no ambient clock, so
// every label and total the cards show can be unit tested.
//
// The figures themselves are defined once in SQL (wpa.v_lead_sources,
// wpa.v_sales_cycle, wpa.v_pipeline_value). This file only shapes and formats
// what those return.

import { stageLabel } from './crm-widgets'

// wpa.v_lead_sources
export interface LeadSourceRow {
  source: string
  companies: number
  clients: number
}

// wpa.v_sales_cycle. PostgREST can send a numeric as a number or as a string,
// so a measure is widened before it is formatted.
export interface SalesCycleRow {
  avg_days_to_appointment: number | string | null
  avg_days_to_client: number | string | null
  companies_with_appointment: number
  companies_to_client: number
}

// wpa.v_pipeline_value
export interface PipelineValueRow {
  stage: string
  companies: number
  est_monthly_value: number | string | null
}

// The open stages, in pipeline order. The SQL view returns these three even
// when one is empty, so the card always prints the same rows.
export const OPEN_PIPELINE_STAGES = ['identified', 'new_prospect', 'lead'] as const

export const NO_DATA = 'No data yet'

// A numeric field from PostgREST as a number, or null when it is absent or not
// a finite number. Null is meaningful in these views (no data), so 0 must not
// be used as a stand-in.
export function numericValue(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' && value.trim() === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

// Most companies first, then source name, so the biggest source is at the top.
export function sortLeadSources(rows: LeadSourceRow[]): LeadSourceRow[] {
  return [...rows].sort((a, b) => {
    if (b.companies !== a.companies) return b.companies - a.companies
    return a.source.localeCompare(b.source)
  })
}

export function hasLeadSources(rows: LeadSourceRow[]): boolean {
  return rows.length > 0
}

// Clients as a whole-percent share of that source's companies, as text.
export function conversionShare(row: LeadSourceRow): string {
  if (row.companies <= 0) return '0%'
  return `${Math.round((row.clients / row.companies) * 100)}%`
}

// "12 days" or "10.7 days". Null means there was nothing to average, so the
// card says "No data yet" instead of printing a misleading zero.
export function formatDays(value: number | string | null | undefined): string {
  const days = numericValue(value)
  if (days === null) return NO_DATA
  const rounded = Math.round(days * 10) / 10
  return `${rounded} ${rounded === 1 ? 'day' : 'days'}`
}

// Pipeline order first, unknown stages after it by name, so a stage the view
// returns later still reads sensibly.
export function sortPipelineStages(rows: PipelineValueRow[]): PipelineValueRow[] {
  function rank(stage: string): number {
    const index = OPEN_PIPELINE_STAGES.indexOf(stage as (typeof OPEN_PIPELINE_STAGES)[number])
    return index === -1 ? OPEN_PIPELINE_STAGES.length : index
  }
  return [...rows].sort((a, b) => {
    const byRank = rank(a.stage) - rank(b.stage)
    if (byRank !== 0) return byRank
    return a.stage.localeCompare(b.stage)
  })
}

export function pipelineStageLabel(stage: string): string {
  return stageLabel(stage)
}

export function pipelineCompaniesTotal(rows: PipelineValueRow[]): number {
  return rows.reduce((sum, row) => sum + row.companies, 0)
}

// The total estimated value, or null when every stage is null. One stage with
// a value is the total, so the row is never 0 just because a stage is empty.
export function pipelineValueTotal(rows: PipelineValueRow[]): number | null {
  const values = rows
    .map((row) => numericValue(row.est_monthly_value))
    .filter((value): value is number => value !== null)
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0)
}

// The card shows the empty state only when no stage has an estimate.
export function hasPipelineValue(rows: PipelineValueRow[]): boolean {
  return rows.some((row) => numericValue(row.est_monthly_value) !== null)
}

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

// "$2,250" for an estimate, or "No data yet" when the stage has none.
export function formatEstimatedValue(value: number | string | null | undefined): string {
  const amount = numericValue(value)
  if (amount === null) return NO_DATA
  return usd.format(amount)
}
