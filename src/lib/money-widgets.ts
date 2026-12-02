// Row shapes and pure helpers for the three money widgets: profit and loss,
// expenses, and MRR. No React, no Supabase, no ambient clock, so every figure
// and label the cards show can be unit tested.
//
// The arithmetic is defined once in SQL (wpa.v_pnl, wpa.v_expenses,
// wpa.v_mrr). This file only shapes, sorts and formats what those return. It
// never sums anything the views already summed.

import { numericValue, NO_DATA } from './pipeline-widgets'

// wpa.v_pnl
export interface PnlRow {
  month: string
  revenue: number | string | null
  expenses: number | string | null
  net: number | string | null
  owed_to_owner: number | string | null
}

// wpa.v_expenses
export interface ExpenseRow {
  month: string
  category: string
  amount: number | string | null
}

// wpa.v_mrr returns exactly one row.
export interface MrrRow {
  mrr: number | string | null
}

const monthFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  year: 'numeric',
})

// "Jan 2026" from the first-of-month date the view returns. UTC is used on
// purpose: the value is a calendar month with no time of day, so formatting it
// in a local zone could shift it to the previous month for some users.
export function formatMonth(value: string | null | undefined): string {
  if (!value) return ''
  const match = /^(\d{4})-(\d{2})/.exec(value)
  if (!match) return value
  return monthFormat.format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)))
}

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

// A money figure as text. A real zero prints as $0.00, never as "No data yet".
// A negative net prints plainly with the minus sign in front.
export function formatMoney(value: number | string | null | undefined): string {
  const amount = numericValue(value)
  if (amount === null) return NO_DATA
  return usd.format(amount)
}

// Newest month first. The month is an ISO date string, so a plain string
// compare puts the latest month at the top.
export function sortPnlRows(rows: PnlRow[]): PnlRow[] {
  return [...rows].sort((a, b) => b.month.localeCompare(a.month))
}

// Newest month first, then category name inside a month, so a row's position
// does not depend on the order the view happened to return.
export function sortExpenseRows(rows: ExpenseRow[]): ExpenseRow[] {
  return [...rows].sort((a, b) => {
    const byMonth = b.month.localeCompare(a.month)
    if (byMonth !== 0) return byMonth
    return a.category.localeCompare(b.category)
  })
}

export function hasPnl(rows: PnlRow[]): boolean {
  return rows.length > 0
}

export function hasExpenses(rows: ExpenseRow[]): boolean {
  return rows.length > 0
}

// True only when the one MRR row is present, whether it is 0 or a real sum.
// A missing row means the view returned nothing, which is the empty state.
export function hasMrr(row: MrrRow | null | undefined): row is MrrRow {
  return row !== null && row !== undefined
}
