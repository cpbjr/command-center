// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const gbpHooks = vi.hoisted(() => ({
  useGbpAnalytics: vi.fn(),
  useGbpAnalyticsPrior: vi.fn(),
  useAddGbpAnalytics: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/use-gbp-analytics', () => gbpHooks)

import { AnalyticsWidget } from './AnalyticsWidget'

const current = {
  id: 1,
  contract_id: 1,
  period_start: '2026-12-01',
  period_end: '2026-12-07',
  period_type: 'week',
  total_searches: 100,
  direct_searches: 40,
  discovery_searches: 60,
  calls: 5,
  website_clicks: 10,
  direction_requests: 3,
  photo_views: 20,
  review_count: 12,
  avg_rating: 4.5,
  new_reviews: 1,
  citation_count: 8,
  notes: null,
}

beforeEach(() => {
  gbpHooks.useGbpAnalytics.mockReturnValue({ data: current, isLoading: false })
  gbpHooks.useGbpAnalyticsPrior.mockReturnValue({ data: null })
})

afterEach(cleanup)

describe('AnalyticsWidget report dialog', () => {
  it('explains what the generate report dialog does', () => {
    render(<AnalyticsWidget contractId={1} clientName="Acme Plumbing" />)

    fireEvent.click(screen.getByRole('button', { name: /Generate Report/ }))

    expect(
      screen.getByText('Copy the weekly snapshot or the monthly report for this client.'),
    ).toBeTruthy()
  })
})
