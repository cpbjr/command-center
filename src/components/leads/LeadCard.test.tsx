// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { LeadCard } from './LeadCard'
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
  rating: 4.5,
  user_rating_count: 12,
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

afterEach(cleanup)

describe('LeadCard GBP line', () => {
  it('shows the primary type, the rating and the review count', () => {
    const { container } = render(<LeadCard business={business} onClick={() => {}} />)

    expect(screen.getByText('Acme Plumbing')).toBeTruthy()
    expect(container.textContent).toContain('General Contractor')
    expect(container.textContent).toContain('4.5')
    expect(container.textContent).toContain('(12)')
    expect(container.textContent).not.toContain('No GBP')
  })

  it('falls back to the first GBP category when the primary type is empty', () => {
    const { container } = render(
      <LeadCard business={makeBusiness({ gbp_primary_type: '' })} onClick={() => {}} />,
    )

    expect(container.textContent).toContain('Shopping Mall')
    expect(container.textContent).not.toContain('shopping_mall')
    expect(container.textContent).not.toContain('General Contractor')
  })

  it('shows a quiet No GBP marker when there is no profile at all', () => {
    const { container } = render(
      <LeadCard business={makeBusiness(emptyGbp)} onClick={() => {}} />,
    )

    expect(container.textContent).toContain('No GBP')
  })

  it('never prints search_query where a GBP category belongs', () => {
    const { container } = render(
      <LeadCard
        business={makeBusiness({
          ...emptyGbp,
          search_query: 'water damage restoration',
        })}
        onClick={() => {}}
      />,
    )

    expect(container.textContent).not.toContain('water damage restoration')
    expect(container.textContent).toContain('No GBP')
  })

  it('keeps the card a button with no nested anchor and keeps the name truncating', () => {
    const { container } = render(<LeadCard business={business} onClick={() => {}} />)

    const button = container.querySelector('button') as HTMLElement
    expect(button).toBeTruthy()
    expect(button.querySelector('a')).toBeNull()

    // The earlier clipping fix: the name column can shrink and the name truncates.
    const name = screen.getByText('Acme Plumbing')
    expect(name.className).toContain('truncate')
    expect(name.parentElement?.className ?? '').toContain('min-w-0')

    // Extra text must be able to shrink rather than widen the card at 320px.
    const type = screen.getByText('General Contractor')
    expect(type.className).toContain('truncate')
    expect(type.className).toContain('min-w-0')
  })
})
