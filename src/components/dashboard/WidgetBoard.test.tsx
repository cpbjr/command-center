// @vitest-environment happy-dom
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import WidgetBoard from './WidgetBoard'
import WidgetTray from './WidgetTray'
import type { BoardItem } from './WidgetBoard'
import type { LayoutItem } from '@/lib/dashboard-layout'

// The card bodies fetch through React Query and Supabase. This test is about
// dragging, hiding and removing, so the registry is emptied and every card
// keeps its placeholder body.
vi.mock('@/lib/widgets', () => ({ WIDGET_COMPONENTS: {} }))

// happy-dom has no layout engine, so every element reports a zero rect. dnd-kit
// needs real geometry to pick a keyboard target, so each card gets a distinct
// 100px-tall rect in board order. The drag itself still runs through dnd-kit.
const BOARD: BoardItem[] = [
  {
    key: 'today_tasks',
    title: "Today's tasks",
    state: 'shown',
    position: 0,
    size: 'large',
    agentDescription: 'Tasks that are due today.',
  },
  {
    key: 'review_inbox',
    title: 'Review inbox',
    state: 'shown',
    position: 1,
    size: 'medium',
    agentDescription: 'Tasks waiting for review.',
  },
  {
    key: 'quiet_leads',
    title: 'Quiet leads',
    state: 'shown',
    position: 2,
    size: 'medium',
    agentDescription: 'Leads with no recent touch.',
  },
]

const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect

function boardRect(this: Element): DOMRect {
  const widget = this.getAttribute('data-widget')
  const index = widget ? BOARD.findIndex((item) => item.key === widget) : -1
  const top = index === -1 ? 0 : index * 120
  return {
    x: 0,
    y: top,
    top,
    left: 0,
    right: 480,
    bottom: top + 100,
    width: 480,
    height: 100,
    toJSON: () => ({}),
  } as DOMRect
}

beforeEach(() => {
  Element.prototype.getBoundingClientRect = boardRect
})

afterEach(() => {
  Element.prototype.getBoundingClientRect = originalGetBoundingClientRect
  cleanup()
})

function renderBoard(board: BoardItem[] = BOARD) {
  const onMove = vi.fn()
  const onSetState = vi.fn()
  const onUndo = vi.fn()
  render(
    <WidgetBoard board={board} onMove={onMove} onSetState={onSetState} onUndo={onUndo} />,
  )
  return { onMove, onSetState, onUndo }
}

// A board whose prop the test controls, the way DashboardPage passes it down.
// The Undo bar only exists for a removal the board shows, so the test has to
// move the prop to the post-removal board (or back, to model a failed save).
function renderControlledBoard(initial: BoardItem[] = BOARD) {
  const onMove = vi.fn()
  const onSetState = vi.fn()
  const onUndo = vi.fn()

  function boardElement(board: BoardItem[]) {
    return <WidgetBoard board={board} onMove={onMove} onSetState={onSetState} onUndo={onUndo} />
  }

  const view = render(boardElement(initial))

  function showBoard(board: BoardItem[]) {
    view.rerender(boardElement(board))
  }

  return { onMove, onSetState, onUndo, showBoard }
}

function cardKeys(): string[] {
  return Array.from(document.querySelectorAll('article[data-widget]')).map((card) =>
    card.getAttribute('data-widget'),
  ) as string[]
}

const WITHOUT_QUIET_LEADS = BOARD.filter((item) => item.key !== 'quiet_leads')

describe('WidgetBoard', () => {
  it('renders one article per board item in order, each with a move handle', () => {
    renderBoard()
    expect(cardKeys()).toEqual(['today_tasks', 'review_inbox', 'quiet_leads'])
    for (const title of ["Today's Tasks", 'Review Inbox', 'Quiet Leads']) {
      expect(screen.getByRole('button', { name: `Move ${title}` })).toBeTruthy()
    }
    const section = screen.getByRole('region', { name: 'Dashboard widgets' })
    expect(section).toBeTruthy()
    expect(section.tagName).toBe('SECTION')
  })

  it('renders the card actions as icon buttons with no visible words', () => {
    renderBoard()
    for (const title of ["Today's Tasks", 'Review Inbox', 'Quiet Leads']) {
      for (const label of [
        `Move ${title} up`,
        `Move ${title} down`,
        `Hide ${title}`,
        `Remove ${title}`,
      ]) {
        const button = screen.getByRole('button', { name: label })
        expect(button.getAttribute('title')).toBe(label)
        expect(button.textContent).toBe('')
      }
      // The drag handle keeps its own accessible name, so it is never confused
      // with the move-up button.
      expect(screen.getByRole('button', { name: `Move ${title}` })).toBeTruthy()
    }
  })

  it('keeps every card inside its own border', () => {
    renderBoard()
    const cards = Array.from(document.querySelectorAll('article[data-widget]'))
    expect(cards).toHaveLength(BOARD.length)
    for (const card of cards) {
      expect(card.className).toContain('min-w-0')
      expect(card.className).toContain('overflow-hidden')
    }
  })

  it('renders the placeholder body and the later-data line', () => {
    renderBoard()
    expect(screen.getAllByText('Data arrives in a later card.')).toHaveLength(BOARD.length)
  })

  it('does not print the catalog description under the title', () => {
    renderBoard()
    expect(screen.queryByText('Tasks waiting for review.')).toBeNull()
    expect(screen.queryByText('Tasks that are due today.')).toBeNull()
  })

  it('calls onMove with the next index and disables the end moves', () => {
    const { onMove } = renderBoard()

    fireEvent.click(screen.getByRole('button', { name: "Move Today's Tasks down" }))
    expect(onMove).toHaveBeenCalledTimes(1)
    expect(onMove).toHaveBeenCalledWith('today_tasks', 1)

    const firstUp = screen.getByRole('button', { name: "Move Today's Tasks up" })
    const lastDown = screen.getByRole('button', { name: 'Move Quiet Leads down' })
    expect((firstUp as HTMLButtonElement).disabled).toBe(true)
    expect((lastDown as HTMLButtonElement).disabled).toBe(true)
    expect(firstUp.getAttribute('aria-disabled')).toBe('true')
    expect(lastDown.getAttribute('aria-disabled')).toBe('true')

    const middleUp = screen.getByRole('button', { name: 'Move Review Inbox up' })
    expect((middleUp as HTMLButtonElement).disabled).toBe(false)
  })

  it('hides and removes through onSetState and shows an undo that calls onUndo', () => {
    const { onSetState, onUndo, showBoard } = renderControlledBoard()

    fireEvent.click(screen.getByRole('button', { name: 'Hide Review Inbox' }))
    expect(onSetState).toHaveBeenCalledWith('review_inbox', 'hidden')

    fireEvent.click(screen.getByRole('button', { name: 'Remove Quiet Leads' }))
    expect(onSetState).toHaveBeenCalledWith('quiet_leads', 'removed')

    // DashboardPage applies the removal before the save resolves, so the board
    // prop drops the card. The bar follows the board.
    showBoard(WITHOUT_QUIET_LEADS)
    expect(screen.getByText('Quiet leads removed')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Quiet leads removed')).toBeNull()
  })

  it('hides the undo bar at once when a failed save rolls the board back', () => {
    // Real timers on purpose: the bar must already be gone on the rollback
    // render, well before the 8-second Undo timeout could fire.
    const { showBoard } = renderControlledBoard()

    fireEvent.click(screen.getByRole('button', { name: 'Remove Quiet Leads' }))
    showBoard(WITHOUT_QUIET_LEADS)
    expect(screen.getByText('Quiet leads removed')).toBeTruthy()

    // The save failed, so DashboardPage puts the pre-remove rows back: the card
    // is on the board again and there is nothing left to undo.
    showBoard(BOARD)
    expect(cardKeys()).toContain('quiet_leads')
    expect(screen.queryByText('Quiet leads removed')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('hides the undo bar when a later move changes the layout again', () => {
    const { showBoard } = renderControlledBoard()

    fireEvent.click(screen.getByRole('button', { name: 'Remove Quiet Leads' }))
    showBoard(WITHOUT_QUIET_LEADS)
    expect(screen.getByText('Quiet leads removed')).toBeTruthy()

    // A later move reorders the remaining cards, so the removal is no longer
    // the layout the board shows.
    showBoard([WITHOUT_QUIET_LEADS[1], WITHOUT_QUIET_LEADS[0]])
    expect(screen.queryByText('Quiet leads removed')).toBeNull()
  })

  it('moves focus to the next handle after a remove', () => {
    function Harness() {
      const [board, setBoard] = useState<BoardItem[]>(BOARD)
      return (
        <WidgetBoard
          board={board}
          onMove={vi.fn()}
          onSetState={(key) => setBoard((previous) => previous.filter((item) => item.key !== key))}
          onUndo={vi.fn()}
        />
      )
    }

    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Review Inbox' }))
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Move Quiet Leads' }),
    )
  })

  it('moves a card with the keyboard sensor: Space, ArrowDown, Space', async () => {
    const { onMove } = renderBoard()
    const handle = screen.getByRole('button', { name: "Move Today's Tasks" })

    handle.focus()
    fireEvent.keyDown(handle, { key: ' ', code: 'Space' })
    // KeyboardSensor attaches its document listener on the next macrotask.
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0))
    })
    fireEvent.keyDown(document, { key: 'ArrowDown', code: 'ArrowDown' })
    fireEvent.keyDown(document, { key: ' ', code: 'Space' })

    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1))
    expect(onMove).toHaveBeenCalledWith('today_tasks', 1)
  })

  it('cancels a keyboard drag with Escape and does not move', async () => {
    const { onMove } = renderBoard()
    const handle = screen.getByRole('button', { name: "Move Today's Tasks" })

    handle.focus()
    fireEvent.keyDown(handle, { key: ' ', code: 'Space' })
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0))
    })
    fireEvent.keyDown(document, { key: 'ArrowDown', code: 'ArrowDown' })
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })

    await waitFor(() => expect(onMove).not.toHaveBeenCalled())
  })

  it('renders an empty section with no cards and does not throw', () => {
    renderBoard([])
    const section = screen.getByRole('region', { name: 'Dashboard widgets' })
    expect(section).toBeTruthy()
    expect(cardKeys()).toEqual([])
  })

  it('prints the card title in Title Case at 1.2rem', () => {
    renderBoard()
    const heading = screen.getByRole('heading', { level: 2, name: "Today's Tasks" })
    expect(heading.className).toContain('text-[1.2rem]')
    expect(heading.className).not.toContain('text-base')
    expect(screen.getByRole('heading', { level: 2, name: 'Review Inbox' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Quiet Leads' })).toBeTruthy()
  })

  it('keeps the grip alone in the title row and the four actions in a footer after the body', () => {
    renderBoard()
    const card = document.querySelector('article[data-widget="today_tasks"]') as HTMLElement
    const heading = screen.getByRole('heading', { level: 2, name: "Today's Tasks" })
    const titleRow = heading.parentElement as HTMLElement

    const titleButtons = within(titleRow).getAllByRole('button')
    expect(titleButtons).toHaveLength(1)
    expect(titleButtons[0].getAttribute('aria-label')).toBe("Move Today's Tasks")
    expect(titleButtons[0].getAttribute('title')).toBe("Drag Today's Tasks")

    const footer = card.querySelector('[data-card-actions]') as HTMLElement
    expect(footer).toBeTruthy()
    for (const label of [
      "Move Today's Tasks up",
      "Move Today's Tasks down",
      "Hide Today's Tasks",
      "Remove Today's Tasks",
    ]) {
      expect(within(footer).getByRole('button', { name: label })).toBeTruthy()
      expect(within(titleRow).queryByRole('button', { name: label })).toBeNull()
    }

    // The actions come after the body, not beside the title.
    const body = card.querySelector('[data-card-body]') as HTMLElement
    expect(body).toBeTruthy()
    expect(body.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('WidgetTray', () => {
  const hidden: LayoutItem = {
    key: 'lead_sources',
    title: 'Lead sources',
    state: 'hidden',
    position: 0,
  }
  const removed: LayoutItem = {
    key: 'bob_activity',
    title: 'Bob activity',
    state: 'removed',
    position: 0,
  }

  it('groups hidden and removed items and shows and adds them', () => {
    const onSetState = vi.fn()
    render(<WidgetTray tray={[hidden, removed]} onSetState={onSetState} />)

    expect(screen.getByRole('heading', { name: 'Widgets' })).toBeTruthy()
    const hiddenGroup = screen.getByRole('heading', { name: 'Hidden' }).closest('div')
    const removedGroup = screen.getByRole('heading', { name: 'Removed' }).closest('div')
    expect(hiddenGroup?.textContent).toContain('Lead Sources')
    expect(removedGroup?.textContent).toContain('Bob Activity')

    fireEvent.click(screen.getByRole('button', { name: 'Show Lead Sources' }))
    expect(onSetState).toHaveBeenCalledWith('lead_sources', 'shown')

    fireEvent.click(screen.getByRole('button', { name: 'Add Bob Activity' }))
    expect(onSetState).toHaveBeenCalledWith('bob_activity', 'shown')
  })

  it('shows the empty line when nothing is hidden or removed', () => {
    render(<WidgetTray tray={[]} onSetState={vi.fn()} />)
    expect(screen.getByText('Nothing hidden or removed')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Show / })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Add / })).toBeNull()
  })
})
