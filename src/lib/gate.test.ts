// @vitest-environment happy-dom
import { createElement } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client and the books check are replaced with spies so the tests
// can read exactly what the gate hook asks for: the books schema, the invoices
// table, an exact head count, and whether a read fires at all.
const db = vi.hoisted(() => ({ schema: vi.fn() }))
const canRead = vi.hoisted(() => vi.fn())
const callsToday = vi.hoisted(() => vi.fn())

vi.mock('@/lib/supabase', () => ({ supabase: { schema: db.schema } }))
vi.mock('@/hooks/use-dashboard', () => ({ useCanReadBooks: canRead }))
vi.mock('@/hooks/use-calls-today', () => ({ useCallsToday: callsToday }))

import { GATE_DATE, GATE_WINDOW_START, daysLeftToGate, gateProgress, isGateMet } from './gate'
import { useGate } from '@/hooks/use-gate'
import GateStrip from '@/components/dashboard/GateStrip'

// Noon in Denver, so the Denver date and the instant agree on purpose.
const DEC_5 = new Date('2026-12-05T12:00:00-07:00')

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children)
  }
  return { client, Wrapper }
}

// .test.ts cannot hold JSX, so elements are built with createElement.
function wrap(element: ReactNode) {
  const { Wrapper } = makeWrapper()
  return createElement(Wrapper, { children: element })
}

function makeBuilder(result: { count: number | null; error: Error | null }) {
  const not = vi.fn().mockResolvedValue(result)
  const select = vi.fn().mockReturnValue({ not })
  const from = vi.fn().mockReturnValue({ select })
  db.schema.mockReturnValue({ from })
  return { from, select, not }
}

beforeEach(() => {
  db.schema.mockReset()
  canRead.mockReset()
  callsToday.mockReset()
  callsToday.mockReturnValue({ data: 0, isLoading: false, error: null })
})

afterEach(() => {
  cleanup()
})

describe('daysLeftToGate', () => {
  it('counts Denver calendar days to the gate', () => {
    expect(GATE_DATE).toBe('2027-03-31')
    expect(daysLeftToGate(DEC_5)).toBe(116)
  })

  it('uses the Denver date when UTC has already rolled over', () => {
    // 06:30Z on Dec 6 is still 23:30 on Dec 5 in Denver.
    expect(daysLeftToGate(new Date('2026-12-06T06:30:00Z'))).toBe(116)
  })

  it('uses the Denver date before a UTC gate morning', () => {
    // 05:30Z on Mar 31 is still Mar 30 in Denver, so one day is left.
    expect(daysLeftToGate(new Date('2027-03-31T05:30:00Z'))).toBe(1)
  })

  it('is 0 on the gate date', () => {
    expect(daysLeftToGate(new Date('2027-03-31T12:00:00-06:00'))).toBe(0)
  })

  it('never goes negative after the gate', () => {
    expect(daysLeftToGate(new Date('2027-04-01T12:00:00-06:00'))).toBe(0)
    expect(daysLeftToGate(new Date('2028-01-01T12:00:00-07:00'))).toBe(0)
  })
})

describe('gateProgress', () => {
  it('starts at zero on the plan date and is full on the gate date', () => {
    expect(GATE_WINDOW_START).toBe('2026-11-30')
    expect(gateProgress(new Date('2026-11-30T12:00:00-07:00'))).toBe(0)
    expect(gateProgress(new Date('2027-03-31T00:00:00-06:00'))).toBe(1)
  })

  it('clamps before the window and after the gate', () => {
    expect(gateProgress(new Date('2026-11-01T12:00:00-07:00'))).toBe(0)
    expect(gateProgress(new Date('2027-05-01T12:00:00-06:00'))).toBe(1)
  })

  it('measures Dec 5 as five of the window days', () => {
    expect(gateProgress(DEC_5)).toBeCloseTo(5 / 121, 6)
  })
})

describe('isGateMet', () => {
  it('is false at 0 paying clients', () => {
    expect(isGateMet(0)).toBe(false)
  })

  it('is true from the first paying client on', () => {
    expect(isGateMet(1)).toBe(true)
    expect(isGateMet(2)).toBe(true)
  })
})

describe('useGate', () => {
  it('asks for an exact head count of invoices with a payment', async () => {
    canRead.mockReturnValue({ data: true, isLoading: false })
    const { from, select, not } = makeBuilder({ count: 2, error: null })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useGate(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.payingClients).toBe(2))
    expect(db.schema).toHaveBeenCalledWith('books')
    expect(from).toHaveBeenCalledWith('invoices')
    expect(select).toHaveBeenCalledWith('*', { count: 'exact', head: true })
    expect(not).toHaveBeenCalledWith('payment_transaction_id', 'is', null)
  })

  it('reads nothing and reports 0 when books cannot be read', async () => {
    canRead.mockReturnValue({ data: false, isLoading: false })

    const { Wrapper } = makeWrapper()
    const { result } = renderHook(() => useGate(), { wrapper: Wrapper })

    expect(result.current.isLoading).toBe(false)
    expect(result.current.payingClients).toBe(0)
    expect(result.current.isFetching).toBe(false)
    expect(db.schema).not.toHaveBeenCalled()
  })
})

describe('GateStrip', () => {
  it('renders the Denver day count and 0 of 1 before the first payment', async () => {
    canRead.mockReturnValue({ data: true, isLoading: false })
    makeBuilder({ count: 0, error: null })

    render(wrap(createElement(GateStrip, { today: DEC_5 })))

    await waitFor(() =>
      expect(screen.getByTestId('gate-clients').textContent).toBe('0 of 1'),
    )
    expect(screen.getByTestId('gate-days').textContent).toBe('116')
    expect(screen.getByText('Days left')).toBeTruthy()
    expect(screen.getByText('Clients closed')).toBeTruthy()
  })

  it('fills the ring to the fraction of the window and names both facts', async () => {
    canRead.mockReturnValue({ data: true, isLoading: false })
    makeBuilder({ count: 2, error: null })

    render(wrap(createElement(GateStrip, { today: DEC_5 })))

    expect(
      screen.getByRole('img', {
        name: '116 days left, 4 percent of the way to March 31, 2027',
      }),
    ).toBeTruthy()
    const arc = screen.getByTestId('gate-ring-arc')
    const circumference = 2 * Math.PI * 24
    const dash = Number.parseFloat(arc.getAttribute('stroke-dasharray') ?? '')
    expect(dash / circumference).toBeCloseTo(5 / 121, 4)
    await waitFor(() => expect(screen.getByTestId('gate-days').textContent).toBe('116'))
  })

  it('adds Done on the paying label once the first payment lands', async () => {
    canRead.mockReturnValue({ data: true, isLoading: false })
    makeBuilder({ count: 1, error: null })

    render(wrap(createElement(GateStrip, { today: DEC_5 })))

    await waitFor(() =>
      expect(screen.getByTestId('gate-clients').textContent).toBe('1 of 1'),
    )
    expect(screen.getByText(/Done/)).toBeTruthy()
  })

  it('clears both figures while loading', () => {
    canRead.mockReturnValue({ data: undefined, isLoading: true })

    render(wrap(createElement(GateStrip, { today: DEC_5 })))

    expect(screen.getByTestId('gate-days').textContent).toBe('')
    expect(screen.getByTestId('gate-clients').textContent).toBe('')
  })

  it('reads Could not load when the payment count fails', async () => {
    canRead.mockReturnValue({ data: true, isLoading: false })
    makeBuilder({ count: null, error: new Error('nope') })

    render(wrap(createElement(GateStrip, { today: DEC_5 })))

    await waitFor(() =>
      expect(screen.getByTestId('gate-clients').textContent).toBe('Could not load'),
    )
    expect(screen.getByTestId('gate-days').textContent).toBe('116')
  })
})
