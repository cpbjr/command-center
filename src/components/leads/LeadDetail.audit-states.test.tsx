// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

// Every business hook LeadDetail reads is replaced. The child panels are
// stubbed so this file only proves the Audit section's three states. The audit
// trigger keeps a marker testid so "no Run audit control" is a real assertion.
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
vi.mock('./AuditTriggerButton', () => ({
  AuditTriggerButton: ({ hasAudit }: { hasAudit: boolean }) => (
    <button type="button" data-testid="audit-trigger">
      {hasAudit ? 'Re-run Audit' : 'Run Audit'}
    </button>
  ),
}))
vi.mock('./EstimatedValueField', () => ({ EstimatedValueField: () => null }))
vi.mock('./ConvertToClientDialog', () => ({ ConvertToClientDialog: () => null }))
vi.mock('@/components/contacts/ContactList', () => ({ ContactList: () => null }))
vi.mock('@/components/tasks/EntityTaskList', () => ({ EntityTaskList: () => null }))
vi.mock('@/components/shared/ActivityFeed', () => ({ ActivityFeed: () => null }))
vi.mock('@/components/clients/DocumentList', () => ({ DocumentList: () => null }))

import { LeadDetail } from './LeadDetail'
import type { Business, BusinessAudit } from '@/hooks/use-businesses'

const business: Business = {
  id: 'edf67c28-c095-4774-a49c-bcb0e48637f2',
  name: 'Superior Gutter and Roofing',
  address: '1 Main St, Boise, ID 83702, USA',
  phone: '+120****1212',
  website_url: 'https://superior.example',
  gbp_categories: ['roofer'],
  search_query: 'roofer',
  discovered_at: '2026-11-01T12:00:00Z',
  lifecycle_stage: 'lead',
  dropped_reason: null,
  discovery_rank: 1,
  rank_total_candidates: 10,
  google_maps_uri: 'https://maps.example',
  business_status: 'OPERATIONAL',
  rating: 4.5,
  user_rating_count: 12,
  latest_score: 5,
  notes: '',
  summary: null,
  folder_path: null,
  lead_source: 'referral',
}

// The exact row shape the request mutation inserts, plus the columns the
// audit card reads.
const auditRow = (overrides: Partial<BusinessAudit> = {}): BusinessAudit => ({
  id: 'stub-1',
  business_id: business.id,
  audited_at: '2026-12-06T03:44:00Z',
  score: null,
  has_schema: null,
  has_sameas: null,
  category_aligned: null,
  nap_consistent: null,
  mobile_speed_score: null,
  pitch_summary: 'MANUAL_AUDIT_REQUESTED - 2026-12-06T03:44:00Z',
  ...overrides,
})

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

function renderDrawer(audit: BusinessAudit | null) {
  hooks.useBusinessAudit.mockReturnValue({ data: audit })
  render(<LeadDetail business={business} open onOpenChange={() => {}} />)
  return screen.getByTestId('audit-card')
}

describe('LeadDetail audit section three states', () => {
  it('shows the pending stub as In progress with no second Run audit control', () => {
    const card = renderDrawer(auditRow())

    expect(within(card).getByText('In progress')).toBeTruthy()
    expect(within(card).queryByTestId('audit-trigger')).toBeNull()
    expect(screen.queryByText('No audit yet')).toBeNull()
    // A pending stub must not print a score, and must not print N/A either.
    expect(screen.queryByText('N/A')).toBeNull()
  })

  it('shows No audit yet plus the Run audit control when there is no row', () => {
    const card = renderDrawer(null)

    expect(within(card).getByText('No audit yet')).toBeTruthy()
    const trigger = within(card).getByTestId('audit-trigger')
    expect(trigger.textContent).toBe('Run Audit')
    expect(screen.queryByText('In progress')).toBeNull()
  })

  it('shows the real score for a completed audit', () => {
    const card = renderDrawer(
      auditRow({
        score: 5,
        has_schema: true,
        pitch_summary: 'Strong local signals, thin service copy.',
        audited_at: '2026-12-06T03:46:59Z',
      }),
    )

    expect(within(card).getByText('Score')).toBeTruthy()
    expect(within(card).getByText('5')).toBeTruthy()
    expect(within(card).queryByText('In progress')).toBeNull()
    expect(within(card).queryByText('No audit yet')).toBeNull()
    expect(within(card).getByTestId('audit-trigger').textContent).toBe('Re-run Audit')
  })

  it('prints a genuine zero score instead of N/A or an empty state', () => {
    const card = renderDrawer(
      auditRow({
        score: 0,
        pitch_summary: 'No schema markup, NAP mismatch, slow mobile page.',
        audited_at: '2026-12-06T03:46:59Z',
      }),
    )

    expect(within(card).getByText('0')).toBeTruthy()
    expect(within(card).queryByText('N/A')).toBeNull()
    expect(within(card).queryByText('In progress')).toBeNull()
    expect(within(card).queryByText('No audit yet')).toBeNull()
  })
})

// LeadsPage keeps LeadDetail mounted after the sheet closes, so the poll must
// be scoped to the open drawer: null id while closed, real id while open.
describe('LeadDetail audit polling scope', () => {
  it('passes null to useBusinessAudit while the drawer is closed', () => {
    hooks.useBusinessAudit.mockClear()
    render(<LeadDetail business={business} open={false} onOpenChange={() => {}} />)

    expect(hooks.useBusinessAudit).toHaveBeenCalledWith(null)
    expect(hooks.useBusinessAudit).not.toHaveBeenCalledWith(business.id)
  })

  it('passes the business id to useBusinessAudit while the drawer is open', () => {
    hooks.useBusinessAudit.mockClear()
    render(<LeadDetail business={business} open onOpenChange={() => {}} />)

    expect(hooks.useBusinessAudit).toHaveBeenCalledWith(business.id)
  })
})
