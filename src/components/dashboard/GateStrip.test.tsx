// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

// Both readers are replaced, so the strip is tested for what it paints: the
// three cards, the figures, the words and the colours they carry.
const hooks = vi.hoisted(() => ({
  useGate: vi.fn(),
  useCallsToday: vi.fn(),
}))

vi.mock('@/hooks/use-gate', () => ({ useGate: hooks.useGate }))
vi.mock('@/hooks/use-calls-today', () => ({ useCallsToday: hooks.useCallsToday }))

import GateStrip from './GateStrip'

// Noon in Denver on each weekday, so the Denver day and the instant agree.
const MONDAY = new Date('2026-12-07T12:00:00-07:00')
const SUNDAY = new Date('2026-12-06T12:00:00-07:00')

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

function renderStrip(today: Date) {
  return render(<GateStrip today={today} />)
}

function callsCard(): HTMLElement {
  const card = document.querySelector<HTMLElement>('[data-card="calls-today"]')
  if (!card) throw new Error('calls card not rendered')
  return card
}

beforeEach(() => {
  hooks.useGate.mockReset()
  hooks.useCallsToday.mockReset()
  hooks.useGate.mockReturnValue({ payingClients: 0, isLoading: false, error: null })
  hooks.useCallsToday.mockReturnValue(ready(0))
})

afterEach(cleanup)

describe('GateStrip top cards', () => {
  it('renders days left, clients closed and calls made today in one row', () => {
    renderStrip(MONDAY)

    expect(screen.getByTestId('gate-days').textContent).toBe('114')
    expect(screen.getByTestId('gate-clients').textContent).toBe('0 of 1')
    expect(screen.getByText('Clients closed')).toBeTruthy()
    expect(screen.getByText('Calls made today')).toBeTruthy()
    expect(screen.getByText('of 3')).toBeTruthy()
    expect(screen.getByTestId('gate-ring-arc')).toBeTruthy()
  })

  it('stacks the three cards on phone width and splits them into equal columns from sm', () => {
    renderStrip(MONDAY)

    const row = callsCard().parentElement
    expect(row?.className).toContain('grid-cols-1')
    expect(row?.className).toContain('sm:grid-cols-3')

    const order = Array.from(row?.querySelectorAll('[data-card]') ?? []).map((card) =>
      card.getAttribute('data-card'),
    )
    expect(order).toEqual(['days-left', 'clients-closed', 'calls-today'])
  })
})

describe('clients closed card', () => {
  it('reads 0 of 1 while the gate is unmet, on a neutral card', () => {
    renderStrip(MONDAY)

    const card = document.querySelector<HTMLElement>('[data-card="clients-closed"]')
    expect(card?.className).toContain('bg-warmwhite')
    expect(screen.queryByText('Done')).toBeNull()
  })

  it('turns green with white text and reads Done once one client is closed', () => {
    hooks.useGate.mockReturnValue({ payingClients: 1, isLoading: false, error: null })

    renderStrip(MONDAY)

    const card = document.querySelector<HTMLElement>('[data-card="clients-closed"]')
    expect(screen.getByTestId('gate-clients').textContent).toBe('1 of 1')
    expect(card?.className).toContain('bg-signal-onpace')
    expect(card?.className).toContain('text-white')
    expect(screen.getByText('Done')).toBeTruthy()
  })
})

describe('calls made today card', () => {
  it.each([
    [0, 'bg-signal-behind'],
    [1, 'bg-signal-behind'],
    [2, 'bg-signal-close'],
    [3, 'bg-signal-onpace'],
    [5, 'bg-signal-onpace'],
  ])('paints %i calls on a weekday with %s', (count, className) => {
    hooks.useCallsToday.mockReturnValue(ready(count))
    renderStrip(MONDAY)

    expect(callsCard().className).toContain(className)
    expect(screen.getByTestId('calls-today-count').textContent).toBe(String(count))
  })

  it('shows the count and its pace in words, never colour alone', () => {
    hooks.useCallsToday.mockReturnValue(ready(1))
    renderStrip(MONDAY)

    expect(screen.getByTestId('calls-today-state').textContent).toBe('Behind')
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('1 call today, behind')
  })

  it('reads Close at two and On pace at three', () => {
    hooks.useCallsToday.mockReturnValue(ready(2))
    const { rerender } = renderStrip(MONDAY)
    expect(screen.getByTestId('calls-today-state').textContent).toBe('Close')

    hooks.useCallsToday.mockReturnValue(ready(3))
    rerender(<GateStrip today={MONDAY} />)
    expect(screen.getByTestId('calls-today-state').textContent).toBe('On pace')
  })

  it.each([0, 2, 3])('stays neutral and reads Rest day on Sunday at %i calls', (count) => {
    hooks.useCallsToday.mockReturnValue(ready(count))
    renderStrip(SUNDAY)

    expect(callsCard().className).not.toContain('bg-signal')
    expect(screen.getByTestId('calls-today-count').textContent).toBe(String(count))
    expect(screen.getByText('Rest day')).toBeTruthy()
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe(
      `${count} ${count === 1 ? 'call' : 'calls'} today, rest day`,
    )
  })

  it('reads Could not load instead of a made-up count', () => {
    hooks.useCallsToday.mockReturnValue({ data: undefined, isLoading: false, error: new Error('x') })
    renderStrip(MONDAY)

    expect(callsCard().className).not.toContain('bg-signal')
    expect(screen.getByText('Could not load')).toBeTruthy()
  })
})
