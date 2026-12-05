import { describe, it, expect } from 'vitest'
import {
  buildLayout,
  moveTo,
  moveUp,
  moveDown,
  setWidgetState,
  undoRemove,
  toSaveRows,
} from './dashboard-layout'
import { DEFAULT_LAYOUT } from './widgets'
import type { DashboardWidgetCatalogRow, DashboardWidgetRow, WidgetState } from './widgets'

// Catalog fixture: same keys, titles and requires_books flags as
// wpa.dashboard_widget_catalog in 20261202120000_dashboard_schema.sql, in the
// same order.
function catalogRow(
  widget_key: string,
  title: string,
  requires_books: boolean,
  size = 'medium',
): DashboardWidgetCatalogRow {
  return {
    widget_key,
    title,
    size,
    source: `wpa.v_${widget_key}`,
    agent_description: `${title} rows.`,
    requires_books,
  }
}

const CATALOG: DashboardWidgetCatalogRow[] = [
  catalogRow('stage_board', 'Stage board', false, 'large'),
  catalogRow('stage_movement', 'Stage movement', false),
  catalogRow('quiet_leads', 'Quiet leads', false),
  catalogRow('weekly_outreach', 'Weekly outreach', false),
  catalogRow('appointments', 'Appointments booked', false),
  catalogRow('lead_sources', 'Lead sources', false),
  catalogRow('sales_cycle', 'Sales cycle', false),
  catalogRow('pipeline_value', 'Pipeline value', false),
  catalogRow('pnl', 'Profit and loss', true, 'large'),
  catalogRow('expenses', 'Expenses', true),
  catalogRow('mrr', 'Monthly recurring revenue', false),
  catalogRow('cash_runway', 'Cash and runway', true),
  catalogRow('revenue_by_client', 'Revenue by client', true),
  catalogRow('hourly_rate', 'Hourly rate', true),
  catalogRow('overdue_invoices', 'Overdue invoices', true),
  catalogRow('today_tasks', "Today's tasks", false),
  catalogRow('review_inbox', 'Review inbox', false),
  catalogRow('bob_activity', 'Bob activity', false),
]

// A wpa.dashboard_widgets row as the client reads it. user_id is set by the
// database default in live, never by the client; the fixture carries one anyway.
function savedRow(widget_key: string, state: WidgetState, position: number): DashboardWidgetRow {
  return {
    user_id: '00000000-0000-0000-0000-000000000001',
    widget_key,
    state,
    position,
    updated_at: '2026-12-02T00:00:00Z',
  }
}

const DEFAULT_BOARD = [
  'weekly_outreach',
  'appointments',
  'sales_cycle',
  'stage_movement',
  'stage_board',
  'today_tasks',
  'review_inbox',
  'expenses',
  'hourly_rate',
  'pnl',
  'mrr',
  'cash_runway',
]

const DEFAULT_TRAY = [
  'quiet_leads',
  'lead_sources',
  'pipeline_value',
  'revenue_by_client',
  'overdue_invoices',
  'bob_activity',
]

const boardKeys = (layout: ReturnType<typeof buildLayout>) => layout.board.map((item) => item.key)
const trayKeys = (layout: ReturnType<typeof buildLayout>) => layout.tray.map((item) => item.key)

describe('buildLayout', () => {
  it('returns the default board order and puts lead_sources in the tray with no saved rows', () => {
    const layout = buildLayout(CATALOG, [], true)
    expect(boardKeys(layout)).toEqual(DEFAULT_BOARD)
    expect(trayKeys(layout)).toEqual(DEFAULT_TRAY)
    expect(trayKeys(layout)).toContain('lead_sources')
    expect(layout.board.map((item) => item.position)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ])
    expect(layout.board[0]).toEqual({
      key: 'weekly_outreach',
      title: 'Weekly outreach',
      state: 'shown',
      position: 0,
    })
    expect(layout.board.every((item) => item.state === 'shown')).toBe(true)
    expect(layout.tray.every((item) => item.state === 'hidden')).toBe(true)
  })

  it('lets a saved row move a default-shown widget into the tray', () => {
    const layout = buildLayout(CATALOG, [savedRow('stage_board', 'hidden', 0)], true)
    expect(boardKeys(layout)).toEqual(DEFAULT_BOARD.filter((key) => key !== 'stage_board'))
    const inTray = layout.tray.find((item) => item.key === 'stage_board')
    expect(inTray?.state).toBe('hidden')
    expect(trayKeys(layout)).toContain('stage_board')
  })

  it('lets a saved order win over the default order', () => {
    const reversed = [...DEFAULT_BOARD].reverse()
    const saved = reversed.map((key, position) => savedRow(key, 'shown', position))
    const layout = buildLayout(CATALOG, saved, true)
    expect(boardKeys(layout)).toEqual(reversed)
  })

  it('ignores a saved row whose key is not in the catalog', () => {
    const layout = buildLayout(CATALOG, [savedRow('mystery_card', 'shown', 0)], true)
    expect(boardKeys(layout)).toEqual(DEFAULT_BOARD)
    expect(trayKeys(layout)).toEqual(DEFAULT_TRAY)
  })

  it('shows a catalog widget that is missing from the defaults at the end of the board', () => {
    const withNew = [...CATALOG, catalogRow('profit_forecast', 'Profit forecast', false)]
    const layout = buildLayout(withNew, [], true)
    expect(boardKeys(layout)).toEqual([...DEFAULT_BOARD, 'profit_forecast'])
    expect(layout.board[layout.board.length - 1].position).toBe(DEFAULT_BOARD.length)
  })

  it('drops requires_books widgets from board and tray when canReadBooks is false', () => {
    const layout = buildLayout(CATALOG, [], false)
    const everywhere = [...boardKeys(layout), ...trayKeys(layout)]
    for (const key of ['pnl', 'cash_runway', 'expenses', 'revenue_by_client', 'hourly_rate', 'overdue_invoices']) {
      expect(everywhere).not.toContain(key)
    }
    expect(boardKeys(layout)).not.toContain('pnl')
    expect(boardKeys(layout)).not.toContain('cash_runway')
    expect(boardKeys(layout)).toContain('mrr')
    expect(layout.board.length + layout.tray.length).toBe(18 - 6)

    const withBooks = buildLayout(CATALOG, [], true)
    expect(boardKeys(withBooks)).toContain('pnl')
    expect(boardKeys(withBooks)).toContain('cash_runway')
    expect(boardKeys(withBooks)).toContain('expenses')
    expect(trayKeys(withBooks)).toContain('overdue_invoices')
  })

  it('renumbers gaps and duplicate positions 0..n-1 with catalog-order tie-break', () => {
    // Catalog order among these five: stage_board (0), weekly_outreach (3),
    // appointments (4), today_tasks (15), review_inbox (16).
    const small = CATALOG.filter((row) =>
      ['stage_board', 'weekly_outreach', 'appointments', 'today_tasks', 'review_inbox'].includes(
        row.widget_key,
      ),
    )
    const saved = [
      savedRow('today_tasks', 'shown', 4),
      savedRow('review_inbox', 'shown', 4),
      savedRow('stage_board', 'shown', 1),
      savedRow('weekly_outreach', 'shown', 1),
      // appointments has no saved row: its default position is 4.
    ]
    const layout = buildLayout(small, saved, true)
    expect(boardKeys(layout)).toEqual([
      'stage_board',
      'weekly_outreach',
      'appointments',
      'today_tasks',
      'review_inbox',
    ])
    expect(layout.board.map((item) => item.position)).toEqual([0, 1, 2, 3, 4])
  })

  it('returns an empty board and tray for an empty catalog without throwing', () => {
    const layout = buildLayout([], [], true)
    expect(layout).toEqual({ board: [], tray: [] })
    expect(toSaveRows(layout)).toEqual([])
  })
})

describe('moveTo, moveUp, moveDown', () => {
  const layout = buildLayout(CATALOG, [], true)

  it('moves a board item down to a given index and renumbers', () => {
    const moved = moveTo(layout, 'today_tasks', 2)
    expect(boardKeys(moved).slice(0, 3)).toEqual(['weekly_outreach', 'appointments', 'today_tasks'])
    expect(moved.board.map((item) => item.position)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ])
    // The input layout is untouched.
    expect(boardKeys(layout)).toEqual(DEFAULT_BOARD)
  })

  it('clamps an index below zero to the front and above the end to the back', () => {
    expect(boardKeys(moveTo(layout, 'today_tasks', -3))[0]).toBe('today_tasks')
    const toEnd = moveTo(layout, 'today_tasks', 99)
    expect(toEnd.board[toEnd.board.length - 1].key).toBe('today_tasks')
    expect(toEnd.board).toHaveLength(DEFAULT_BOARD.length)
  })

  it('moves one step with moveUp and moveDown', () => {
    expect(boardKeys(moveUp(layout, 'stage_board')).slice(2, 5)).toEqual([
      'sales_cycle',
      'stage_board',
      'stage_movement',
    ])
    expect(boardKeys(moveDown(layout, 'stage_board')).slice(3, 6)).toEqual([
      'stage_movement',
      'today_tasks',
      'stage_board',
    ])
  })

  it('stays put at the ends', () => {
    expect(boardKeys(moveUp(layout, 'weekly_outreach'))).toEqual(DEFAULT_BOARD)
    expect(boardKeys(moveDown(layout, 'cash_runway'))).toEqual(DEFAULT_BOARD)
  })

  it('leaves the layout unchanged for a key that is not on the board', () => {
    expect(boardKeys(moveTo(layout, 'lead_sources', 0))).toEqual(DEFAULT_BOARD)
    expect(boardKeys(moveUp(layout, 'lead_sources'))).toEqual(DEFAULT_BOARD)
  })
})

describe('setWidgetState and undoRemove', () => {
  const layout = buildLayout(CATALOG, [], true)

  it('hides then shows a widget at the end of the board', () => {
    const { layout: hidden, previous } = setWidgetState(layout, 'today_tasks', 'hidden')
    expect(boardKeys(hidden)).not.toContain('today_tasks')
    expect(previous).toEqual({ key: 'today_tasks', index: 5 })
    const trayItem = hidden.tray.find((item) => item.key === 'today_tasks')
    expect(trayItem?.state).toBe('hidden')

    const { layout: shown, previous: shownPrevious } = setWidgetState(hidden, 'today_tasks', 'shown')
    expect(shown.board[shown.board.length - 1].key).toBe('today_tasks')
    expect(boardKeys(shown)).toEqual([
      ...DEFAULT_BOARD.filter((key) => key !== 'today_tasks'),
      'today_tasks',
    ])
    expect(shownPrevious).toBeNull()
  })

  it('removes then undoRemove restores the old index', () => {
    const { layout: removed, previous } = setWidgetState(layout, 'today_tasks', 'removed')
    expect(boardKeys(removed)).not.toContain('today_tasks')
    expect(previous).toEqual({ key: 'today_tasks', index: 5 })
    expect(removed.tray.find((item) => item.key === 'today_tasks')?.state).toBe('removed')

    const restored = undoRemove(removed, previous)
    expect(boardKeys(restored)).toEqual(DEFAULT_BOARD)
    expect(restored.board.map((item) => item.position)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ])
    expect(trayKeys(restored)).not.toContain('today_tasks')
  })

  it('clamps an undo index past the end of the board', () => {
    const { layout: removed } = setWidgetState(layout, 'today_tasks', 'removed')
    const restored = undoRemove(removed, { key: 'today_tasks', index: 99 })
    expect(restored.board[restored.board.length - 1].key).toBe('today_tasks')
  })

  it('shows a tray widget at the end of the board without a previous slot', () => {
    const { layout: shown, previous } = setWidgetState(layout, 'lead_sources', 'shown')
    expect(previous).toBeNull()
    expect(shown.board[shown.board.length - 1].key).toBe('lead_sources')
    expect(trayKeys(shown)).not.toContain('lead_sources')
  })

  it('leaves the layout unchanged when the widget is already in that state', () => {
    const { layout: hiddenAgain } = setWidgetState(layout, 'lead_sources', 'hidden')
    expect(trayKeys(hiddenAgain)).toEqual(DEFAULT_TRAY)
    const { layout: shownAgain } = setWidgetState(layout, 'today_tasks', 'shown')
    expect(boardKeys(shownAgain)).toEqual(DEFAULT_BOARD)
  })

  it('returns the layout unchanged for undoRemove with no previous item', () => {
    expect(boardKeys(undoRemove(layout, null))).toEqual(DEFAULT_BOARD)
  })
})

describe('toSaveRows', () => {
  it('covers every kept widget once with contiguous positions inside the board', () => {
    const layout = buildLayout(CATALOG, [], true)
    const rows = toSaveRows(layout)
    expect(rows).toHaveLength(DEFAULT_BOARD.length + DEFAULT_TRAY.length)
    expect(new Set(rows.map((row) => row.widget_key)).size).toBe(rows.length)

    const boardRows = rows.filter((row) => row.state === 'shown')
    expect(boardRows.map((row) => row.widget_key)).toEqual(DEFAULT_BOARD)
    expect(boardRows.map((row) => row.position)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ])

    const hiddenRows = rows.filter((row) => row.state === 'hidden')
    expect(hiddenRows.map((row) => row.widget_key)).toEqual(DEFAULT_TRAY)
    expect(hiddenRows.map((row) => row.position)).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('keeps hidden and removed rows in separate contiguous position groups', () => {
    const { layout: withRemoved } = setWidgetState(
      buildLayout(CATALOG, [], true),
      'today_tasks',
      'removed',
    )
    const rows = toSaveRows(withRemoved)
    expect(rows.find((row) => row.widget_key === 'today_tasks')?.state).toBe('removed')
    const shownRows = rows.filter((row) => row.state === 'shown')
    expect(shownRows.map((row) => row.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    const hiddenRows = rows.filter((row) => row.state === 'hidden')
    expect(hiddenRows.map((row) => row.position)).toEqual([0, 1, 2, 3, 4, 5])
    const removedRows = rows.filter((row) => row.state === 'removed')
    expect(removedRows).toEqual([{ widget_key: 'today_tasks', state: 'removed', position: 0 }])
  })

  it('omits books widgets that the caller cannot read', () => {
    const rows = toSaveRows(buildLayout(CATALOG, [], false))
    expect(rows.map((row) => row.widget_key)).not.toContain('pnl')
    expect(rows.map((row) => row.widget_key)).not.toContain('cash_runway')
  })
})

describe('DEFAULT_LAYOUT', () => {
  it('has 18 entries, 12 shown then 6 hidden, all unique', () => {
    expect(DEFAULT_LAYOUT).toHaveLength(18)
    expect(DEFAULT_LAYOUT.filter((entry) => entry.state === 'shown')).toHaveLength(12)
    expect(DEFAULT_LAYOUT.filter((entry) => entry.state === 'hidden')).toHaveLength(6)
    expect(new Set(DEFAULT_LAYOUT.map((entry) => entry.key)).size).toBe(18)
  })

  it('leads with the four questions in the approved order', () => {
    expect(DEFAULT_LAYOUT.map((entry) => entry.key)).toEqual([
      'weekly_outreach',
      'appointments',
      'sales_cycle',
      'stage_movement',
      'stage_board',
      'today_tasks',
      'review_inbox',
      'expenses',
      'hourly_rate',
      'pnl',
      'mrr',
      'cash_runway',
      'quiet_leads',
      'lead_sources',
      'pipeline_value',
      'revenue_by_client',
      'overdue_invoices',
      'bob_activity',
    ])
  })

  it('shows monthly expenses on the board and still keeps every key', () => {
    const expenses = DEFAULT_LAYOUT.find((entry) => entry.key === 'expenses')
    expect(expenses?.state).toBe('shown')
    expect(DEFAULT_LAYOUT.map((entry) => entry.key)).toContain('hourly_rate')
    expect(DEFAULT_LAYOUT.map((entry) => entry.key)).toContain('bob_activity')
  })
})
