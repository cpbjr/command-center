// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

// Every business hook LeadDetail reads is replaced. The child panels are
// stubbed so this test only proves the detail view mounts the lead source
// field and wires it to the save hook.
const hooks = vi.hoisted(() => ({
  mutate: vi.fn(),
  useBusinessAudit: vi.fn(),
  useBusinessValue: vi.fn(),
  useMoveToStage: vi.fn(),
  useMarkDropped: vi.fn(),
  useEndEngagement: vi.fn(),
  useUpdateBusinessNotes: vi.fn(),
  useUpdateBusinessFolderPath: vi.fn(),
  useDeleteBusiness: vi.fn(),
  useUpdateBusinessLeadSource: vi.fn(),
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
  phone: '+12085551212',
  website_url: 'https://acme.example',
  gbp_categories: ['plumber'],
  search_query: 'plumber',
  discovered_at: '2026-11-01T12:00:00Z',
  lifecycle_stage: 'lead',
  dropped_reason: null,
  discovery_rank: 1,
  rank_total_candidates: 10,
  google_maps_uri: 'https://maps.example',
  business_status: 'OPERATIONAL',
  rating: 4.5,
  user_rating_count: 12,
  latest_score: 3,
  notes: '',
  folder_path: null,
  lead_source: 'referral',
}

beforeEach(() => {
  hooks.mutate.mockReset()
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
  hooks.useDeleteBusiness.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
  hooks.useUpdateBusinessLeadSource.mockReturnValue({ mutate: hooks.mutate, isError: false })
})

afterEach(cleanup)

describe('LeadDetail lead source', () => {
  it('shows the stored source and saves a picked one', () => {
    render(<LeadDetail business={business} open onOpenChange={() => {}} />)

    const field = screen.getByLabelText('Lead source') as HTMLSelectElement
    expect(field.value).toBe('referral')

    fireEvent.change(field, { target: { value: 'maps_scan' } })

    expect(hooks.mutate).toHaveBeenCalledWith({ id: 'b1', lead_source: 'maps_scan' })
  })
})
