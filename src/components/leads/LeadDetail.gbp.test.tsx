// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

// Every business hook LeadDetail reads is replaced. Child panels are stubbed so
// this file only proves the Details tab's GBP block.
const hooks = vi.hoisted(() => ({
  useBusinessAudit: vi.fn(),
  useBusinessValue: vi.fn(),
  useMoveToStage: vi.fn(),
  useMarkDropped: vi.fn(),
  useEndEngagement: vi.fn(),
  useUpdateBusinessNotes: vi.fn(),
  useUpdateBusinessFolderPath: vi.fn(),
  useUpdateBusiness: vi.fn(),
  useUpdateBusinessLeadSource: vi.fn(),
  useRequestAudit: vi.fn(),
}))

vi.mock('@/hooks/use-businesses', () => hooks)
vi.mock('./AuditTriggerButton', () => ({ AuditTriggerButton: () => null }))
vi.mock('./EstimatedValueField', () => ({ EstimatedValueField: () => null }))
vi.mock('./ConvertToClientDialog', () => ({ ConvertToClientDialog: () => null }))
vi.mock('@/components/contacts/ContactList', () => ({ ContactList: () => null }))
vi.mock('@/components/tasks/EntityTaskList', () => ({ EntityTaskList: () => null }))
vi.mock('@/components/shared/ActivityFeed', () => ({ ActivityFeed: () => null }))
vi.mock('@/components/clients/DocumentList', () => ({ DocumentList: () => null }))

import { LeadDetail } from './LeadDetail'
import type { Business } from '@/hooks/use-businesses'

const business: Business = {
  id: 'b1',
  name: 'Acme Plumbing',
  address: '1 Main St, Boise, ID 83702, USA',
  phone: '+120****1212',
  website_url: 'https://acme.example',
  gbp_primary_type: 'General Contractor',
  gbp_categories: ['shopping_mall', 'point_of_interest'],
  search_query: 'general contractor near me',
  discovered_at: '2026-11-01T12:00:00Z',
  lifecycle_stage: 'lead',
  dropped_reason: null,
  discovery_rank: 1,
  rank_total_candidates: 10,
  google_maps_uri: 'https://maps.example/?cid=1',
  business_status: 'OPERATIONAL',
  rating: 4.6,
  user_rating_count: 128,
  latest_score: 3,
  notes: '',
  summary: null,
  folder_path: null,
  lead_source: 'referral',
}

function makeBusiness(overrides: Partial<Business> = {}): Business {
  return { ...business, ...overrides }
}

const emptyGbp: Partial<Business> = {
  gbp_primary_type: '',
  gbp_categories: [],
  google_maps_uri: '',
  rating: null,
  user_rating_count: null,
}

beforeEach(() => {
  hooks.useBusinessAudit.mockReturnValue({ data: null })
  hooks.useBusinessValue.mockReturnValue({ data: null })
  for (const name of [
    'useMoveToStage',
    'useMarkDropped',
    'useEndEngagement',
    'useUpdateBusinessNotes',
    'useUpdateBusinessFolderPath',
  ] as const) {
    hooks[name].mockReturnValue({ mutate: vi.fn() })
  }
  hooks.useUpdateBusiness.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
  hooks.useUpdateBusinessLeadSource.mockReturnValue({ mutate: vi.fn(), isError: false })
  hooks.useRequestAudit.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
})

afterEach(cleanup)

function renderDrawer(biz: Business) {
  render(<LeadDetail business={biz} open onOpenChange={() => {}} />)
  return screen.getByTestId('gbp-block')
}

describe('LeadDetail GBP block', () => {
  it('shows the primary type, readable category chips, rating, reviews and a safe Maps link', () => {
    const block = renderDrawer(business)

    expect(within(block).getByText('General Contractor')).toBeTruthy()
    // Category slugs are Google type names: read as words on the chip.
    expect(within(block).getByText('Shopping Mall')).toBeTruthy()
    expect(within(block).getByText('Point Of Interest')).toBeTruthy()
    expect(within(block).queryByText('shopping_mall')).toBeNull()
    expect(within(block).queryByText('point_of_interest')).toBeNull()
    expect(block.textContent).toContain('4.6')
    expect(block.textContent).toContain('128')

    const maps = within(block).getByRole('link', { name: 'Open in Google Maps' })
    expect(maps.getAttribute('href')).toBe('https://maps.example/?cid=1')
    expect(maps.getAttribute('target')).toBe('_blank')
    expect(maps.getAttribute('rel')).toBe('noopener noreferrer')
    expect(maps.className).toContain('min-w-0')
  })

  it('prints a slug-shaped primary type raw while the category chip is prettified', () => {
    const block = renderDrawer(
      makeBusiness({
        gbp_primary_type: 'shopping_mall',
        gbp_categories: ['veterinary_care'],
      }),
    )

    // The primary type column is printed exactly as stored.
    expect(within(block).getByText('shopping_mall')).toBeTruthy()
    // The category chip takes the display path.
    expect(within(block).getByText('Veterinary Care')).toBeTruthy()
  })

  it('says exactly No Google Business Profile on file when the profile is empty', () => {
    const block = renderDrawer(makeBusiness(emptyGbp))

    expect(block.textContent).toContain('No Google Business Profile on file')
    expect(within(block).queryByRole('link')).toBeNull()
  })

  it('never prints search_query as a category when gbp_categories is empty', () => {
    const block = renderDrawer(
      makeBusiness({
        ...emptyGbp,
        search_query: 'water damage restoration',
      }),
    )

    expect(within(block).queryByText('water damage restoration')).toBeNull()
    expect(within(block).getByText('No Google Business Profile on file')).toBeTruthy()
  })
})
