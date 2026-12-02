import { describe, expect, it } from 'vitest'
import {
  BOB_ACTIVITY_LIMIT,
  activityTypeLabel,
  dueLabel,
  formatDenverDate,
  hasBobActivity,
  hasReviewInbox,
  hasTodayTasks,
  sortBobActivityRows,
  sortReviewInboxRows,
  sortTodayTaskRows,
  taskStatusLabel,
} from './today-widgets'
import type { BobActivityRow, ReviewInboxRow, TodayTaskRow } from './today-widgets'

function task(patch: Partial<TodayTaskRow> & { task_id: number }): TodayTaskRow {
  return {
    title: `Task ${patch.task_id}`,
    status: 'todo',
    due_date: '2026-12-02',
    days_overdue: 0,
    company_name: null,
    ...patch,
  }
}

function review(patch: Partial<ReviewInboxRow> & { task_id: number }): ReviewInboxRow {
  return {
    title: `Review ${patch.task_id}`,
    company_name: null,
    entered_review_at: '2026-12-01T12:00:00+00:00',
    ...patch,
  }
}

function bob(patch: Partial<BobActivityRow> & { activity_id: number }): BobActivityRow {
  return {
    type: 'call',
    summary: `Bob ${patch.activity_id}`,
    business_id: null,
    happened_at: '2026-12-02T12:00:00+00:00',
    ...patch,
  }
}

describe('dueLabel', () => {
  it('says Due today for zero days overdue', () => {
    expect(dueLabel(0)).toBe('Due today')
  })

  it('says Overdue by N days, with a singular for one', () => {
    expect(dueLabel(1)).toBe('Overdue by 1 day')
    expect(dueLabel(12)).toBe('Overdue by 12 days')
  })

  it('accepts the string a numeric column can arrive as', () => {
    expect(dueLabel('3')).toBe('Overdue by 3 days')
  })

  it('says No data yet when the day count is missing', () => {
    expect(dueLabel(null)).toBe('No data yet')
    expect(dueLabel(undefined)).toBe('No data yet')
  })
})

describe('taskStatusLabel', () => {
  it('maps the live status values to the labels the task screens use', () => {
    expect(taskStatusLabel('todo')).toBe('To Do')
    expect(taskStatusLabel('in_progress')).toBe('In Progress')
    expect(taskStatusLabel('blocked')).toBe('Blocked')
    expect(taskStatusLabel('review')).toBe('Review')
    expect(taskStatusLabel('done')).toBe('Done')
  })

  it('shows an unknown status as its raw text instead of a blank', () => {
    expect(taskStatusLabel('archived')).toBe('archived')
    expect(taskStatusLabel(null)).toBe('')
  })
})

describe('activityTypeLabel', () => {
  it('maps the activity types to readable labels', () => {
    expect(activityTypeLabel('call')).toBe('Call')
    expect(activityTypeLabel('stage_change')).toBe('Stage change')
    expect(activityTypeLabel('appointment')).toBe('Appointment')
  })

  it('shows an unknown type as its raw text', () => {
    expect(activityTypeLabel('sms')).toBe('sms')
    expect(activityTypeLabel(null)).toBe('')
  })
})

describe('sortTodayTaskRows', () => {
  it('puts the oldest due date first, then the lowest task id', () => {
    const rows = [
      task({ task_id: 30, due_date: '2026-12-02' }),
      task({ task_id: 20, due_date: '2026-11-29' }),
      task({ task_id: 10, due_date: '2026-12-02' }),
    ]

    expect(sortTodayTaskRows(rows).map((row) => row.task_id)).toEqual([20, 10, 30])
  })

  it('puts a row with no due date last instead of dropping it', () => {
    const rows = [
      task({ task_id: 1, due_date: null }),
      task({ task_id: 2, due_date: '2026-12-02' }),
    ]

    expect(sortTodayTaskRows(rows).map((row) => row.task_id)).toEqual([2, 1])
  })

  it('does not mutate the input', () => {
    const rows = [
      task({ task_id: 1, due_date: '2026-12-02' }),
      task({ task_id: 2, due_date: '2026-11-30' }),
    ]
    sortTodayTaskRows(rows)
    expect(rows.map((row) => row.task_id)).toEqual([1, 2])
  })
})

describe('sortReviewInboxRows', () => {
  it('puts the oldest review first and breaks a tie by task id', () => {
    const rows = [
      review({ task_id: 5, entered_review_at: '2026-12-01T12:00:00+00:00' }),
      review({ task_id: 7, entered_review_at: '2026-11-20T12:00:00+00:00' }),
      review({ task_id: 3, entered_review_at: '2026-12-01T12:00:00+00:00' }),
    ]

    expect(sortReviewInboxRows(rows).map((row) => row.task_id)).toEqual([7, 3, 5])
  })

  it('puts a row with no review time last', () => {
    const rows = [
      review({ task_id: 1, entered_review_at: null }),
      review({ task_id: 2, entered_review_at: '2026-12-01T12:00:00+00:00' }),
    ]

    expect(sortReviewInboxRows(rows).map((row) => row.task_id)).toEqual([2, 1])
  })
})

describe('sortBobActivityRows', () => {
  it('puts the newest activity first and breaks a tie by activity id', () => {
    const rows = [
      bob({ activity_id: 2, happened_at: '2026-12-01T10:00:00+00:00' }),
      bob({ activity_id: 4, happened_at: '2026-12-02T10:00:00+00:00' }),
      bob({ activity_id: 3, happened_at: '2026-12-02T10:00:00+00:00' }),
    ]

    expect(sortBobActivityRows(rows).map((row) => row.activity_id)).toEqual([4, 3, 2])
  })

  it('keeps only the ten newest rows even if the caller sends more', () => {
    const rows = Array.from({ length: 14 }, (_, index) =>
      bob({
        activity_id: index + 1,
        happened_at: new Date(Date.UTC(2026, 11, 1, index)).toISOString(),
      }),
    )

    const sorted = sortBobActivityRows(rows)
    expect(sorted).toHaveLength(BOB_ACTIVITY_LIMIT)
    expect(sorted.map((row) => row.activity_id)).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5])
  })

  it('puts a row with no time last', () => {
    const rows = [
      bob({ activity_id: 1, happened_at: null }),
      bob({ activity_id: 2, happened_at: '2026-12-02T10:00:00+00:00' }),
    ]

    expect(sortBobActivityRows(rows).map((row) => row.activity_id)).toEqual([2, 1])
  })
})

describe('formatDenverDate', () => {
  it('prints the Denver calendar date, not the UTC date', () => {
    // 02:30 UTC on Dec 3 is still the evening of Dec 2 in Denver (MST).
    expect(formatDenverDate('2026-12-03T02:30:00+00:00')).toBe('Dec 2, 2026')
  })

  it('says No data yet when the instant is missing', () => {
    expect(formatDenverDate(null)).toBe('No data yet')
  })
})

describe('has rows', () => {
  it('is true only when the list has a row', () => {
    expect(hasTodayTasks([task({ task_id: 1 })])).toBe(true)
    expect(hasTodayTasks([])).toBe(false)
    expect(hasReviewInbox([review({ task_id: 1 })])).toBe(true)
    expect(hasReviewInbox([])).toBe(false)
    expect(hasBobActivity([bob({ activity_id: 1 })])).toBe(true)
    expect(hasBobActivity([])).toBe(false)
  })
})
