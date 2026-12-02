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

// wpa.v_cash_runway returns exactly one row.
export interface CashRunwayRow {
  cash: number | string | null
  burn_3mo: number | string | null
  runway_months: number | string | null
}

// wpa.v_revenue_by_client
export interface RevenueByClientRow {
  client_name: string
  revenue: number | string | null
}

// wpa.v_hourly_rate returns exactly one row.
export interface HourlyRateRow {
  revenue: number | string | null
  hours: number | string | null
  hourly_rate: number | string | null
}

// wpa.v_overdue_invoices
export interface OverdueInvoiceRow {
  invoice_number: string
  client_name: string | null
  total: number | string | null
  due_date: string | null
  days_overdue: number | string | null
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

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

// A runway in months, one decimal place. A null is the honest No data yet: the
// view returns null when cash is not above 0 or burn is 0, never a division.
export function formatMonths(value: number | string | null | undefined): string {
  const amount = numericValue(value)
  if (amount === null) return NO_DATA
  return `${amount.toFixed(1)} months`
}

// Logged hours, one decimal place. The view sums whole intervals, so a part
// hour is normal.
export function formatHours(value: number | string | null | undefined): string {
  const amount = numericValue(value)
  if (amount === null) return NO_DATA
  return `${amount.toFixed(1)} hours`
}

// Days overdue as whole days, with a singular for one.
export function formatDays(value: number | string | null | undefined): string {
  const amount = numericValue(value)
  if (amount === null) return NO_DATA
  const days = Math.round(amount)
  return days === 1 ? '1 day' : `${days} days`
}

// A calendar date the view returns, formatted without a time zone shift. The
// value is a date with no time of day, so UTC is deliberate.
export function formatDate(value: string | null | undefined): string {
  if (!value) return NO_DATA
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return value
  return dateFormat.format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))),
  )
}

// Largest revenue first, then client name, so a row's position does not depend
// on the order the view happened to return.
export function sortRevenueByClientRows(rows: RevenueByClientRow[]): RevenueByClientRow[] {
  return [...rows].sort((a, b) => {
    const byRevenue = (numericValue(b.revenue) ?? 0) - (numericValue(a.revenue) ?? 0)
    if (byRevenue !== 0) return byRevenue
    return a.client_name.localeCompare(b.client_name)
  })
}

// Oldest due date first, then invoice number. An ISO date compares as a
// string, so no parsing is needed.
export function sortOverdueInvoiceRows(rows: OverdueInvoiceRow[]): OverdueInvoiceRow[] {
  return [...rows].sort((a, b) => {
    const byDue = (a.due_date ?? '').localeCompare(b.due_date ?? '')
    if (byDue !== 0) return byDue
    return a.invoice_number.localeCompare(b.invoice_number)
  })
}

// One-row views: a row is data even when its numbers are 0, because the view
// only returns a row for a books member. A missing row is the empty state.
export function hasCashRunway(row: CashRunwayRow | null | undefined): row is CashRunwayRow {
  return row !== null && row !== undefined
}

export function hasHourlyRate(row: HourlyRateRow | null | undefined): row is HourlyRateRow {
  return row !== null && row !== undefined
}

export function hasRevenueByClient(rows: RevenueByClientRow[]): boolean {
  return rows.length > 0
}

export function hasOverdueInvoices(rows: OverdueInvoiceRow[]): boolean {
  return rows.length > 0
}
