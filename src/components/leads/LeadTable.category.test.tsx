// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

// LeadTable reads two mutations and mounts the convert dialog. Both are
// replaced so the test never needs a Supabase client or a router.
const hooks = vi.hoisted(() => ({
  useMoveToStage: vi.fn(),
  useMarkDropped: vi.fn(),
}))

vi.mock('@/hooks/use-businesses', () => hooks)
vi.mock('./ConvertToClientDialog', () => ({ ConvertToClientDialog: () => null }))

import { LeadTable } from './LeadTable'
import type { Business } from '@/hooks/use-businesses'

const baseBusiness: Business = {
  id: 'b1',
  name: 'Acme Plumbing',
  address: '1 Main St, Boise, ID 83702, USA',
  phone: '+120****1212',
  website_url: 'https://acme.example',
  gbp_primary_type: '',
  gbp_categories: ['shopping_mall'],
  search_query: 'gutter repair boise',
  discovered_at: '2026-11-01T12:00:00Z',
  lifecycle_stage: 'lead',
  dropped_reason: null,
  discovery_rank: 1,
  rank_total_candidates: 10,
  google_maps_uri: '',
  business_status: 'OPERATIONAL',
  rating: 4.5,
  user_rating_count: 12,
  latest_score: 3,
  notes: '',
  summary: null,
  folder_path: null,
  lead_source: 'referral',
}

function makeBusiness(overrides: Partial<Business> = {}): Business {
  return { ...baseBusiness, ...overrides }
}

type TableProps = Parameters<typeof LeadTable>[0]

function renderTable(businesses: Business[]) {
  const props: TableProps = {
    businesses,
    total: businesses.length,
    page: 0,
    pageSize: 25,
    onPageChange: vi.fn(),
    onSelectBusiness: vi.fn(),
    selectedId: null,
  }
  return render(<LeadTable {...props} />)
}

function rowFor(name: string): HTMLTableRowElement {
  const cell = screen.getByText(name)
  const row = cell.closest('tr')
  if (!row) throw new Error(`no row rendered for ${name}`)
  return row as HTMLTableRowElement
}

// Column order: Name, City, Category, Score, Status, Rating, Phone, Web.
function categoryCell(name: string): string {
  const cells = rowFor(name).querySelectorAll('td')
  return (cells[2]?.textContent ?? '').trim()
}

function renderedRowNames(): string[] {
  return Array.from(document.querySelectorAll('tbody tr')).map(
    (row) => (row.querySelector('td')?.textContent ?? '').trim(),
  )
}

beforeEach(() => {
  hooks.useMoveToStage.mockReturnValue({ mutate: vi.fn() })
  hooks.useMarkDropped.mockReturnValue({ mutate: vi.fn() })
})

afterEach(cleanup)

describe('LeadTable Category cell', () => {
  it('prints the GBP category as words, never the stored slug', () => {
    renderTable([makeBusiness()])

    expect(categoryCell('Acme Plumbing')).toBe('Shopping Mall')
    expect(categoryCell('Acme Plumbing')).not.toContain('shopping_mall')
    expect(categoryCell('Acme Plumbing')).not.toContain('gutter repair boise')
  })

  it('prints a dash, not the discovery search term, when there is no GBP category', () => {
    renderTable([
      makeBusiness({ gbp_categories: [], search_query: 'gutter repair boise' }),
    ])

    expect(categoryCell('Acme Plumbing')).toBe('—')

    // Assert on the row itself, not the document: a search box the user typed
    // into may legitimately echo the term.
    expect(rowFor('Acme Plumbing').textContent).not.toContain('gutter repair boise')
    expect(renderedRowNames()).toEqual(['Acme Plumbing'])
  })

  it('prints a dash when there is no GBP category and no search term, even with a rating', () => {
    renderTable([
      makeBusiness({ gbp_categories: [], search_query: '', rating: 4.2 }),
    ])

    expect(categoryCell('Acme Plumbing')).toBe('—')
    // The rating column is untouched by this change.
    const cells = rowFor('Acme Plumbing').querySelectorAll('td')
    expect((cells[5]?.textContent ?? '').trim()).toBe('4.2')
  })
})

describe('LeadTable category sort', () => {
  // Old rule: raw stored category, else search_query, else the dash.
  const bakery = makeBusiness({
    id: 'c',
    name: 'Corner Bakery',
    gbp_categories: ['bakery'],
    search_query: '',
  })
  const muffler = makeBusiness({
    id: 'b',
    name: 'Boise Muffler',
    gbp_categories: [],
    search_query: 'muffler shop',
  })
  const zoo = makeBusiness({
    id: 'a',
    name: 'Zoo Supply',
    gbp_categories: ['zoo'],
    search_query: 'pet store',
  })

  it('keeps the order the old category rule produced, not the order of the printed labels', () => {
    renderTable([zoo, muffler, bakery])

    fireEvent.click(screen.getByText('Category'))

    // Sort keys: bakery < muffler shop < zoo.
    // Printed labels would sort as: Bakery < Zoo < —, a different order.
    expect(renderedRowNames()).toEqual([
      'Corner Bakery',
      'Boise Muffler',
      'Zoo Supply',
    ])
  })
})
