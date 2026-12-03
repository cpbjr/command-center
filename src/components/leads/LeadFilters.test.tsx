// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

// The category hook is the only hook this filter reads. It is replaced so the
// test does not need a Supabase client.
const hooks = vi.hoisted(() => ({ useBusinessCategories: vi.fn() }))

vi.mock('@/hooks/use-businesses', () => hooks)

import { LeadFilters } from './LeadFilters'
import type { LifecycleStage } from '@/lib/lifecycle'

const onLeadSourceChange = vi.fn()

const baseProps = {
  search: '',
  onSearchChange: vi.fn(),
  stageFilter: [] as LifecycleStage[],
  onStageFilterChange: vi.fn(),
  category: '',
  onCategoryChange: vi.fn(),
  scoreRange: [0, 5] as [number, number],
  onScoreRangeChange: vi.fn(),
  noWebsite: false,
  onNoWebsiteChange: vi.fn(),
}

beforeEach(() => {
  onLeadSourceChange.mockReset()
  hooks.useBusinessCategories.mockReset()
  hooks.useBusinessCategories.mockReturnValue({ data: ['plumber'] })
})

afterEach(cleanup)

function sourceFilter() {
  return screen.getByLabelText('Lead source') as HTMLSelectElement
}

describe('LeadFilters lead source', () => {
  it('offers the six lead sources plus an all-sources option', () => {
    render(
      <LeadFilters
        {...baseProps}
        leadSource=""
        onLeadSourceChange={onLeadSourceChange}
      />,
    )

    const values = Array.from(sourceFilter().options).map((o) => o.value)
    expect(values).toEqual([
      '',
      'saw_in_person',
      'referral',
      'maps_scan',
      'event',
      'inbound',
      'existing_relationship',
    ])
  })

  it('shows the active source and reports a picked source', () => {
    render(
      <LeadFilters
        {...baseProps}
        leadSource=""
        onLeadSourceChange={onLeadSourceChange}
      />,
    )

    fireEvent.change(sourceFilter(), { target: { value: 'maps_scan' } })

    expect(onLeadSourceChange).toHaveBeenCalledWith('maps_scan')
  })

  it('reports an empty string when All sources is picked', () => {
    render(
      <LeadFilters
        {...baseProps}
        leadSource="referral"
        onLeadSourceChange={onLeadSourceChange}
      />,
    )

    expect(sourceFilter().value).toBe('referral')
    fireEvent.change(sourceFilter(), { target: { value: '' } })

    expect(onLeadSourceChange).toHaveBeenCalledWith('')
  })
})
