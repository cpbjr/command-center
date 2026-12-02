// The dashboard layout logic. Pure functions only: no React, no Supabase, no
// clock. Everything here can be unit tested and every case the UI hits (drag,
// hide, remove, undo, a failed books check, an empty catalog) is decided here.
//
// Model: the catalog says what exists, DEFAULT_LAYOUT says where a first visit
// puts it, and the user's saved rows override those defaults per widget. The
// result is split into a board (shown, ordered) and a tray (hidden first, then
// removed, each in position order). Items dropped by the books check appear in
// neither list.

import { DEFAULT_LAYOUT } from './widgets'
import type {
  DashboardWidgetCatalogRow,
  DefaultLayoutEntry,
  SavedLayoutRow,
  WidgetState,
} from './widgets'

export interface LayoutItem {
  key: string
  title: string
  state: WidgetState
  position: number
}

export interface Layout {
  board: LayoutItem[]
  tray: LayoutItem[]
}

// Where an item sat before it left the board, so Remove can be undone.
export interface SavedSlot {
  key: string
  index: number
}

// One row per widget as it is written to wpa.dashboard_widgets. Same shape as
// the fields the layout reads back.
export type SaveRow = SavedLayoutRow

interface Candidate extends LayoutItem {
  catalogIndex: number
}

const DEFAULT_BY_KEY = new Map<string, DefaultLayoutEntry>(
  DEFAULT_LAYOUT.map((entry) => [entry.key, entry]),
)

function toLayoutItem(item: Candidate): LayoutItem {
  return { key: item.key, title: item.title, state: item.state, position: item.position }
}

function renumber(items: LayoutItem[]): LayoutItem[] {
  return items.map((item, position) => ({ ...item, position }))
}

function unchanged(layout: Layout): Layout {
  return {
    board: layout.board.map((item) => ({ ...item })),
    tray: layout.tray.map((item) => ({ ...item })),
  }
}

// Hidden before removed, then position order. Array#sort is stable, so items
// that share a position keep the order they already had.
function sortTray(items: LayoutItem[]): LayoutItem[] {
  const rank = (state: WidgetState) => (state === 'hidden' ? 0 : 1)
  return [...items].sort((a, b) => rank(a.state) - rank(b.state) || a.position - b.position)
}

function renumberTray(items: LayoutItem[]): LayoutItem[] {
  return renumber(sortTray(items))
}

// Adds or moves an item inside the tray, appending it to the end of its own
// state group so a newly hidden card lands after the ones already hidden.
function putInTray(tray: LayoutItem[], item: LayoutItem): LayoutItem[] {
  const rest = tray.filter((existing) => existing.key !== item.key)
  const group = rest.filter((existing) => existing.state === item.state)
  const nextPosition =
    group.length === 0 ? 0 : Math.max(...group.map((existing) => existing.position)) + 1
  return renumberTray([...rest, { ...item, position: nextPosition }])
}

export function buildLayout(
  catalog: readonly DashboardWidgetCatalogRow[],
  saved: readonly SavedLayoutRow[],
  canReadBooks: boolean,
): Layout {
  const savedByKey = new Map<string, SavedLayoutRow>()
  for (const row of saved) {
    // The primary key is (user_id, widget_key), so a duplicate cannot come from
    // the database. If one arrives anyway, the first row wins.
    if (!savedByKey.has(row.widget_key)) savedByKey.set(row.widget_key, row)
  }

  const board: Candidate[] = []
  const tray: Candidate[] = []

  catalog.forEach((row, catalogIndex) => {
    // A money widget the caller cannot read is dropped from both lists. It is
    // not shown as zero, and it is not offered in the tray either.
    if (row.requires_books && !canReadBooks) return

    const savedRow = savedByKey.get(row.widget_key)
    const fallback = DEFAULT_BY_KEY.get(row.widget_key)
    const state: WidgetState = savedRow?.state ?? fallback?.state ?? 'shown'
    // A catalog widget with no default and no saved row goes after everything
    // else on the board; the renumber pass turns that into a real index.
    const position = savedRow?.position ?? fallback?.position ?? catalog.length + catalogIndex

    const item: Candidate = {
      key: row.widget_key,
      title: row.title,
      state,
      position,
      catalogIndex,
    }
    if (state === 'shown') board.push(item)
    else tray.push(item)
  })

  const orderedBoard = board
    .slice()
    .sort((a, b) => a.position - b.position || a.catalogIndex - b.catalogIndex)
    .map(toLayoutItem)

  return {
    board: renumber(orderedBoard),
    tray: renumberTray(tray.map(toLayoutItem)),
  }
}

export function moveTo(layout: Layout, key: string, toIndex: number): Layout {
  const from = layout.board.findIndex((item) => item.key === key)
  if (from === -1) return unchanged(layout)

  const board = layout.board.slice()
  const [item] = board.splice(from, 1)
  const target = Math.max(0, Math.min(Math.trunc(toIndex), board.length))
  board.splice(target, 0, item)

  return { board: renumber(board), tray: layout.tray.map((entry) => ({ ...entry })) }
}

export function moveUp(layout: Layout, key: string): Layout {
  const from = layout.board.findIndex((item) => item.key === key)
  if (from <= 0) return unchanged(layout)
  return moveTo(layout, key, from - 1)
}

export function moveDown(layout: Layout, key: string): Layout {
  const from = layout.board.findIndex((item) => item.key === key)
  if (from === -1 || from >= layout.board.length - 1) return unchanged(layout)
  return moveTo(layout, key, from + 1)
}

// Hiding or removing takes the card off the board and remembers its slot. The
// caller passes `previous` to undoRemove to put it back. Showing a tray card
// appends it to the end of the board.
export function setWidgetState(
  layout: Layout,
  key: string,
  state: WidgetState,
): { layout: Layout; previous: SavedSlot | null } {
  const boardIndex = layout.board.findIndex((item) => item.key === key)
  const trayItem = layout.tray.find((item) => item.key === key)

  if (state === 'shown') {
    if (boardIndex !== -1) return { layout: unchanged(layout), previous: null }
    if (!trayItem) return { layout: unchanged(layout), previous: null }
    const board = renumber([...layout.board, { ...trayItem, state }])
    const tray = renumberTray(layout.tray.filter((item) => item.key !== key))
    return { layout: { board, tray }, previous: null }
  }

  if (boardIndex === -1) {
    // Already in the tray. A state change there keeps its place in the new
    // group, and there is no board slot to undo.
    if (!trayItem || trayItem.state === state) return { layout: unchanged(layout), previous: null }
    const board = layout.board.map((item) => ({ ...item }))
    const tray = putInTray(layout.tray, { ...trayItem, state })
    return { layout: { board, tray }, previous: null }
  }

  const removed = { ...layout.board[boardIndex], state }
  const board = renumber(layout.board.filter((item) => item.key !== key))
  const tray = putInTray(layout.tray, removed)
  return { layout: { board, tray }, previous: { key, index: boardIndex } }
}

export function undoRemove(layout: Layout, previous: SavedSlot | null): Layout {
  if (!previous) return unchanged(layout)
  const trayItem = layout.tray.find((item) => item.key === previous.key)
  if (!trayItem) return unchanged(layout)

  const board = layout.board.slice()
  const target = Math.max(0, Math.min(Math.trunc(previous.index), board.length))
  board.splice(target, 0, { ...trayItem, state: 'shown' })
  const tray = renumberTray(layout.tray.filter((item) => item.key !== previous.key))

  return { board: renumber(board), tray }
}

// The rows to write on save: every kept widget once. Positions are contiguous
// inside each state group (shown, then hidden, then removed).
export function toSaveRows(layout: Layout): SaveRow[] {
  const rows: SaveRow[] = layout.board.map((item, position) => ({
    widget_key: item.key,
    state: 'shown',
    position,
  }))

  const counters: Record<'hidden' | 'removed', number> = { hidden: 0, removed: 0 }
  for (const item of layout.tray) {
    const state = item.state === 'removed' ? 'removed' : 'hidden'
    rows.push({ widget_key: item.key, state, position: counters[state] })
    counters[state] += 1
  }

  return rows
}
