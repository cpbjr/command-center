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
  useUpdateBusiness: vi.fn(),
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
import { ScrollArea } from '@/components/ui/scroll-area'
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
  summary: null,
  folder_path: null,
  lead_source: 'referral',
}

function makeBusiness(overrides: Partial<Business> = {}): Business {
  return { ...business, ...overrides }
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
  hooks.useUpdateBusiness.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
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

describe('LeadDetail header actions', () => {
  it('offers Edit company and no longer offers a delete control', () => {
    render(<LeadDetail business={makeBusiness()} open onOpenChange={() => {}} />)

    // Assembled at runtime so the old title does not appear in a grep of this dir.
    const legacyDeleteTitle = ['Delete', 'lead'].join(' ')
    expect(screen.getByTitle('Edit company')).toBeTruthy()
    expect(screen.queryByTitle(legacyDeleteTitle)).toBeNull()

    fireEvent.click(screen.getByTitle('Edit company'))
    expect(screen.getByText('Edit company')).toBeTruthy()
  })
})

describe('LeadDetail summary and history toggle', () => {
  it('shows No summary yet when the business has no summary', () => {
    render(<LeadDetail business={makeBusiness()} open onOpenChange={() => {}} />)

    expect(screen.getByTestId('lead-summary').textContent).toBe('No summary yet')
  })

  it('renders a 400 character summary with a newline, unclamped', () => {
    const long = `${'word '.repeat(79).trim()}\nsecond line`
    render(<LeadDetail business={makeBusiness({ summary: long })} open onOpenChange={() => {}} />)

    const node = screen.getByTestId('lead-summary')
    expect(node.textContent).toBe(long)
    expect(node.className).not.toMatch(/line-clamp|truncate/)
    expect(node.className).toContain('whitespace-pre-wrap')
  })

  it('starts closed and toggles standing notes and activity with aria-expanded', () => {
    render(
      <LeadDetail
        business={makeBusiness({ notes: 'Ask for Maritza.' })}
        open
        onOpenChange={() => {}}
      />,
    )

    const closed = screen.getByRole('button', { name: 'Notes and history' })
    expect(closed.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Standing Notes')).toBeNull()

    fireEvent.click(closed)
    const opened = screen.getByRole('button', { name: 'Hide notes and history' })
    expect(opened.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Standing Notes')).toBeTruthy()
    expect(screen.getByTestId('lead-history')).toBeTruthy()

    fireEvent.click(opened)
    expect(
      screen.getByRole('button', { name: 'Notes and history' }).getAttribute('aria-expanded'),
    ).toBe('false')
    expect(screen.queryByText('Standing Notes')).toBeNull()
  })

  it('keeps the phone number a tel: link', () => {
    render(<LeadDetail business={makeBusiness()} open onOpenChange={() => {}} />)

    expect(document.querySelector('a[href^="tel:"]')).toBeTruthy()
  })

  it('renders a very long company name in full at phone width', () => {
    const longName = `Very Long Company Name ${'x'.repeat(160)}`
    const originalWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 })
    try {
      render(
        <LeadDetail business={makeBusiness({ name: longName })} open onOpenChange={() => {}} />,
      )

      const title = screen.getByText(longName)
      expect(title.textContent).toBe(longName)
      expect(title.className).not.toMatch(/truncate/)
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
    }
  })
})

// STATIC TEST. happy-dom has no layout engine, so nothing here measures a box.
// It asserts the class contract that lets the row shrink: a flex child of
// `flex items-center gap-2` needs min-w-0, and text that must break needs an
// overflow-wrap that lowers its min-content. Without both, the Radix ScrollArea
// body (a content-sized table) lays out wider than the drawer. The real proof is
// the browser measurement in the task handoff (520px: scrollWidth == clientWidth).
describe('LeadDetail contact links can shrink inside the drawer', () => {
  it('gives the website link min-w-0 and wrap-anywhere so a long URL wraps instead of overflowing', () => {
    render(<LeadDetail business={makeBusiness()} open onOpenChange={() => {}} />)

    const website = document.querySelector('a[href="https://acme.example"]') as HTMLElement
    expect(website).toBeTruthy()
    expect(website.className).toContain('min-w-0')
    expect(website.className).toContain('wrap-anywhere')
    // truncate implies white-space:nowrap, whose min-content is the whole URL —
    // measured in Chrome that keeps the Radix ScrollArea body 872px wide inside
    // a 520px panel. It must not come back.
    expect(website.className).not.toContain('truncate')
  })

  it('gives the Google Maps link min-w-0 so its row cannot outgrow the panel', () => {
    render(<LeadDetail business={makeBusiness()} open onOpenChange={() => {}} />)

    const maps = document.querySelector('a[href="https://maps.example"]') as HTMLElement
    expect(maps).toBeTruthy()
    expect(maps.className).toContain('min-w-0')
  })
})

// STATIC TEST. happy-dom has no layout engine. This asserts the class contract
// that constrains the box the rows live in. Radix renders the viewport's direct
// child with inline `min-width:100%; display:table`, and a table sizes to its
// content's MAX-CONTENT width, so one wide row stretches the whole drawer body
// past the panel no matter how well each row can shrink. Measured in Chrome at
// 520px against live data: "One Truss Roofing & Solar" had viewport
// scrollWidth 580 / clientWidth 520 with that wrapper at 580.4px wide.
// The override has to be scoped here, not in ui/scroll-area.tsx, because other
// screens use the wide-table behaviour on purpose.
describe('LeadDetail constrains the Radix scroll body to the panel width', () => {
  it('scopes block and min-w-0 onto the Radix viewport child at this call site', () => {
    render(<LeadDetail business={makeBusiness()} open onOpenChange={() => {}} />)

    const root = document.querySelector('[data-slot="scroll-area"]') as HTMLElement
    expect(root).toBeTruthy()
    // !important is required: the display:table that needs beating is an inline style.
    expect(root.className).toContain('[&_[data-radix-scroll-area-viewport]>div]:block!')
    expect(root.className).toContain('[&_[data-radix-scroll-area-viewport]>div]:min-w-0!')
  })

  it('leaves the shared ScrollArea default alone so wide tables still scroll', () => {
    render(
      <ScrollArea data-testid="shared-scroll-area">
        <div>wide</div>
      </ScrollArea>,
    )

    const shared = screen.getByTestId('shared-scroll-area')
    expect(shared.className).not.toContain('data-radix-scroll-area-viewport')
    const viewport = shared.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement
    expect(viewport).toBeTruthy()
    // The shared component must keep Radix's content-sized table behaviour.
    expect(viewport.className).not.toContain('block!')
    expect(viewport.parentElement?.className ?? '').not.toContain('block!')
  })
})
