// @vitest-environment happy-dom
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

// The hook is replaced so the component tests can hand it exact rows without a
// Supabase client. The pure helpers under test are the real ones.
const useCallListMock = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-call-list', () => ({ useCallList: useCallListMock }))

import { CALL_LIST_LIMIT, callReason, pickCalls } from './call-list'
import type { CallCandidate } from './call-list'
import CallList from '@/components/dashboard/CallList'

// Noon in Denver, so "today" is unambiguous on both calendars.
const TODAY = new Date('2026-12-05T12:00:00-07:00')

function lead(overrides: Partial<CallCandidate> & { id: string }): CallCandidate {
  return {
    name: `Lead ${overrides.id}`,
    phone: '(208) 555-0100',
    createdAt: '2026-06-01T12:00:00Z',
    lastTouchedOn: null,
    ...overrides,
  }
}

// .test.ts cannot hold JSX, so the component is built with createElement.
function renderList(onOpenLead = vi.fn()) {
  render(createElement(CallList, { today: TODAY, onOpenLead }))
  return onOpenLead
}

describe('pickCalls', () => {
  it('puts never-touched leads first, then the oldest last touch', () => {
    const rows = [
      lead({ id: 'touched-old', lastTouchedOn: '2026-03-09T12:00:00Z' }),
      lead({ id: 'never-new', createdAt: '2026-10-01T12:00:00Z' }),
      lead({ id: 'never-old', createdAt: '2026-02-26T12:00:00Z' }),
      lead({ id: 'touched-recent', lastTouchedOn: '2026-11-30T12:00:00Z' }),
    ]

    const picked = pickCalls(rows, TODAY)
    expect(picked.map((row) => row.id)).toEqual([
      'never-old',
      'never-new',
      'touched-old',
    ])
  })

  it('caps at three', () => {
    expect(CALL_LIST_LIMIT).toBe(3)
    const rows = Array.from({ length: 5 }, (_, index) =>
      lead({ id: `lead-${index}`, createdAt: `2026-0${index + 1}-01T12:00:00Z` }),
    )

    expect(pickCalls(rows, TODAY)).toHaveLength(3)
  })

  it('skips a lead with no phone', () => {
    const rows = [
      lead({ id: 'no-phone', phone: null }),
      lead({ id: 'blank-phone', phone: '   ' }),
      lead({ id: 'callable' }),
    ]

    expect(pickCalls(rows, TODAY).map((row) => row.id)).toEqual(['callable'])
  })

  it('skips a lead touched inside 14 days but keeps one at exactly 14', () => {
    const rows = [
      lead({ id: 'inside', lastTouchedOn: '2026-11-22T12:00:00Z' }),
      lead({ id: 'edge', lastTouchedOn: '2026-11-21T12:00:00Z' }),
    ]

    expect(pickCalls(rows, TODAY).map((row) => row.id)).toEqual(['edge'])
  })

  it('keeps a lead that has no activity row at all', () => {
    const rows = [lead({ id: 'never', lastTouchedOn: null })]

    expect(pickCalls(rows, TODAY).map((row) => row.id)).toEqual(['never'])
  })
})

describe('callReason', () => {
  it('says never contacted with the days since it was added', () => {
    expect(callReason(null, '2026-02-26T15:00:00Z', TODAY)).toBe(
      'Never contacted, added 282d ago',
    )
  })

  it('says the last touch date and how many days ago it was', () => {
    expect(callReason('2026-03-09T12:00:00Z', '2026-01-01T12:00:00Z', TODAY)).toBe(
      'Last touch Mar 9, 271d ago',
    )
  })

  it('reads 0d for a lead created today', () => {
    expect(callReason(null, '2026-12-05T18:00:00Z', TODAY)).toBe(
      'Never contacted, added 0d ago',
    )
  })
})

describe('CallList', () => {
  beforeEach(() => {
    useCallListMock.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('prints No calls today for an empty call list', () => {
    useCallListMock.mockReturnValue({ data: [], isLoading: false, error: null })

    renderList()

    expect(screen.getByText('Calls to Make')).toBeTruthy()
    expect(screen.getByText('No calls today')).toBeTruthy()
  })

  it('shows the name, a tel link and the reason for a callable lead', () => {
    useCallListMock.mockReturnValue({
      data: [
        lead({
          id: 'ascend',
          name: 'Ascend Dental',
          phone: '2085550100',
          lastTouchedOn: '2026-03-09T12:00:00Z',
        }),
      ],
      isLoading: false,
      error: null,
    })
    const onOpenLead = renderList()

    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('tel:2085550100')
    expect(link.textContent).toBe('(208) 555-0100')
    expect(screen.getByText('Last touch Mar 9, 271d ago')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Ascend Dental' }))
    expect(onOpenLead).toHaveBeenCalledWith('ascend')
  })

  it('reads No phone when a row has no number', () => {
    useCallListMock.mockReturnValue({
      data: [lead({ id: 'nophone', name: 'No Number', phone: null })],
      isLoading: false,
      error: null,
    })

    renderList()

    expect(screen.getByText('No phone')).toBeTruthy()
  })
})
