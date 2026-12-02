// Row shapes and pure helpers for the three today widgets: today's tasks, the
// review inbox and Bob's latest activity. No React, no Supabase, no ambient
// clock, so every label and order the cards show can be unit tested.
//
// The selection, the Denver day window and the ten-row limit are defined once
// in SQL (wpa.v_today_tasks, wpa.v_review_inbox, wpa.v_bob_activity). This file
// only sorts, formats and caps what those return.

import { numericValue, NO_DATA } from './pipeline-widgets'

// wpa.v_today_tasks
export interface TodayTaskRow {
  task_id: number
  title: string
  status: string
  due_date: string | null
  days_overdue: number | string | null
  company_name: string | null
}

// wpa.v_review_inbox
export interface ReviewInboxRow {
  task_id: number
  title: string
  company_name: string | null
  entered_review_at: string | null
}

// wpa.v_bob_activity
export interface BobActivityRow {
  activity_id: number
  type: string | null
  summary: string | null
  business_id: string | null
  happened_at: string | null
}

// The view already limits to ten. The sort helper caps again so a card never
// grows past this even if the view changes.
export const BOB_ACTIVITY_LIMIT = 10

// The live status values on wpa_tasks, with the labels the task screens use.
export const TASK_STATUS_LABELS: Record<string, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  blocked: 'Blocked',
  review: 'Review',
  done: 'Done',
}

// A status the app does not know (old data, a new value) is shown as its raw
// text instead of a blank.
export function taskStatusLabel(status: string | null | undefined): string {
  if (!status) return ''
  return TASK_STATUS_LABELS[status] ?? status
}

// The activity types wpa_activity holds, with readable labels.
export const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  call: 'Call',
  email: 'Email',
  meeting: 'Meeting',
  appointment: 'Appointment',
  text: 'Text',
  action: 'Action',
  note: 'Note',
  stage_change: 'Stage change',
}

export function activityTypeLabel(type: string | null | undefined): string {
  if (!type) return ''
  return ACTIVITY_TYPE_LABELS[type] ?? type
}

// "Due today" at 0 days, "Overdue by N days" above it. The view sends 0 for a
// task due today, so the label never has to guess.
export function dueLabel(daysOverdue: number | string | null | undefined): string {
  const days = numericValue(daysOverdue)
  if (days === null) return NO_DATA
  if (days <= 0) return 'Due today'
  return days === 1 ? 'Overdue by 1 day' : `Overdue by ${days} days`
}

// Oldest due date first, then task id. An ISO date compares as a string. A row
// with no due date (the view never returns one) sorts last.
export function sortTodayTaskRows(rows: TodayTaskRow[]): TodayTaskRow[] {
  return [...rows].sort((a, b) => {
    const byDue = (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31')
    if (byDue !== 0) return byDue
    return a.task_id - b.task_id
  })
}

// Oldest update first, then task id, so the oldest review waits at the top.
export function sortReviewInboxRows(rows: ReviewInboxRow[]): ReviewInboxRow[] {
  return [...rows].sort((a, b) => {
    const byEntered = (a.entered_review_at ?? '9999-12-31').localeCompare(
      b.entered_review_at ?? '9999-12-31',
    )
    if (byEntered !== 0) return byEntered
    return a.task_id - b.task_id
  })
}

// Newest activity first, then activity id. Caps at the card's ten rows.
export function sortBobActivityRows(rows: BobActivityRow[]): BobActivityRow[] {
  return [...rows]
    .sort((a, b) => {
      const byTime = (b.happened_at ?? '').localeCompare(a.happened_at ?? '')
      if (byTime !== 0) return byTime
      return b.activity_id - a.activity_id
    })
    .slice(0, BOB_ACTIVITY_LIMIT)
}

// A Denver calendar date from an instant, so an activity stamped 19:00 local on
// the 1st does not print as the 2nd.
const denverDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Denver',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export function formatDenverDate(value: string | null | undefined): string {
  if (!value) return NO_DATA
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return denverDate.format(parsed)
}

export function hasTodayTasks(rows: TodayTaskRow[]): boolean {
  return rows.length > 0
}

export function hasReviewInbox(rows: ReviewInboxRow[]): boolean {
  return rows.length > 0
}

export function hasBobActivity(rows: BobActivityRow[]): boolean {
  return rows.length > 0
}
