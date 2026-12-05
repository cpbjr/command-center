// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The Supabase client is replaced by spies, so this test reads what the card
// asks the database for as well as what it prints: the value column in the
// select, the stage filter, and the gt filter that drops a zero.
const db = vi.hoisted(() => ({ from: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: { from: db.from } }))

import OpenDeals from './OpenDeals'

const TODAY = new Date('2026-12-05T19:00:00Z') // Saturday, Denver noon

interface QueryResult {
  data: unknown
  error: unknown
}

function businessChain(result: QueryResult) {
  const gt = vi.fn().mockResolvedValue(result)
  const inStage = vi.fn(() => ({ gt }))
  const select = vi.fn(() => ({ in: inStage }))
  return { select, in: inStage, gt }
}

function activityChain(result: QueryResult) {
  const range = vi.fn().mockResolvedValue(result)
  const order = vi.fn(() => ({ range }))
  const inIds = vi.fn(() => ({ order }))
  const eq = vi.fn(() => ({ in: inIds }))
  const select = vi.fn(() => ({ eq }))
  return { select, eq, in: inIds, order, range }
}

function wire(businesses: QueryResult, actions: QueryResult = { data: [], error: null }) {
  const business = businessChain(businesses)
  const activity = activityChain(actions)
  db.from.mockImplementation((table: string) =>
    table === 'wpa_businesses' ? { select: business.select } : { select: activity.select },
  )
  return { business, activity }
}

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  const onOpenBusiness = vi.fn()
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  render(
    <Wrapper>
      <OpenDeals today={TODAY} onOpenBusiness={onOpenBusiness} />
    </Wrapper>,
  )
  return { client, onOpenBusiness }
}

const GIESLER = {
  id: 'giesler',
  name: "Giesler's Auto Repair",
  lifecycle_stage: 'lead',
  stage_changed_at: '2026-11-30T19:00:00Z',
  est_monthly_value: 230,
}

beforeEach(() => {
  db.from.mockReset()
})

afterEach(() => {
  cleanup()
})

describe('OpenDeals', () => {
  it('selects the proposed value and asks only for stages above zero', async () => {
    const { business } = wire(
      { data: [GIESLER], error: null },
      {
        data: [{ business_id: 'giesler', summary: 'Call back Friday', occurred_at: '2026-12-01T18:00:00Z' }],
        error: null,
      },
    )

    renderCard()

    await screen.findByText("Giesler's Auto Repair")
    expect(db.from).toHaveBeenCalledWith('wpa_businesses')
    expect(business.select).toHaveBeenCalledWith(
      'id, name, lifecycle_stage, stage_changed_at, est_monthly_value',
    )
    expect(business.in).toHaveBeenCalledWith('lifecycle_stage', ['new_prospect', 'lead'])
    expect(business.gt).toHaveBeenCalledWith('est_monthly_value', 0)
  })

  it('reads the value and the days on one line, then the next action', async () => {
    wire(
      { data: [GIESLER], error: null },
      {
        data: [{ business_id: 'giesler', summary: 'Call back Friday', occurred_at: '2026-12-01T18:00:00Z' }],
        error: null,
      },
    )

    renderCard()

    expect(await screen.findByText("Giesler's Auto Repair")).toBeTruthy()
    expect(screen.getByText('$230/mo · 5 days')).toBeTruthy()
    expect(screen.getByText('Lead')).toBeTruthy()
    expect(screen.getByText('Call back Friday')).toBeTruthy()
  })

  it('shows the four live deals highest value first', async () => {
    wire({
      data: [
        { ...GIESLER, id: 'sol', name: 'SOL Bodywork & Therapeutic Massage', est_monthly_value: 60 },
        { ...GIESLER, id: 'native', name: 'Native Landscape Services', est_monthly_value: 65 },
        { ...GIESLER, id: 'banbury', name: 'BanBury - Maintenance', est_monthly_value: 100 },
        GIESLER,
      ],
      error: null,
    })

    renderCard()

    await screen.findByText("Giesler's Auto Repair")
    const names = screen.getAllByRole('button').map((button) => button.textContent)
    expect(names).toEqual([
      "Giesler's Auto Repair",
      'BanBury - Maintenance',
      'Native Landscape Services',
      'SOL Bodywork & Therapeutic Massage',
    ])
  })

  it('says no deals with a value yet when nothing qualifies', async () => {
    wire({ data: [], error: null })

    renderCard()

    expect(await screen.findByText('No deals with a value yet')).toBeTruthy()
    expect(screen.queryByText('No data yet')).toBeNull()
  })

  it('keeps a long name inside the row at a narrow width', async () => {
    wire({
      data: [{ ...GIESLER, name: 'A very long business name that will not fit in one row at all' }],
      error: null,
    })

    renderCard()

    const button = await screen.findByRole('button', {
      name: 'A very long business name that will not fit in one row at all',
    })
    expect(button.className).toContain('truncate')
    expect(button.closest('li')?.className).toContain('min-w-0')
    expect(button.parentElement?.className).toContain('min-w-0')
  })
})
