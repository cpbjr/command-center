// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const hooks = vi.hoisted(() => ({
  useUpdateBusiness: vi.fn(),
}))

vi.mock('@/hooks/use-businesses', () => hooks)

import { LeadEditDialog } from './LeadEditDialog'
import type { Business } from '@/hooks/use-businesses'

// Same shape as the live Business interface (use-businesses.ts:41-63).
const business: Business = {
  id: 'b1',
  name: 'Acme Plumbing',
  address: '1 Main St, Boise, ID 83702, USA',
  phone: '+1 208 555 1212',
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

let mutateAsync: ReturnType<typeof vi.fn>
let onOpenChange: Mock<(open: boolean) => void>

beforeEach(() => {
  mutateAsync = vi.fn().mockResolvedValue(undefined)
  onOpenChange = vi.fn<(open: boolean) => void>()
  hooks.useUpdateBusiness.mockReturnValue({ mutateAsync, isPending: false })
})

afterEach(cleanup)

describe('LeadEditDialog', () => {
  it('prefills the four identity fields and saves exactly those fields', async () => {
    render(<LeadEditDialog open onOpenChange={onOpenChange} business={business} />)

    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Acme Plumbing')
    expect((screen.getByLabelText('Phone') as HTMLInputElement).value).toBe('+1 208 555 1212')
    expect((screen.getByLabelText('Address') as HTMLInputElement).value).toBe(
      '1 Main St, Boise, ID 83702, USA',
    )
    expect((screen.getByLabelText('Website URL') as HTMLInputElement).value).toBe(
      'https://acme.example',
    )

    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '+1 208 555 0100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith({
      id: 'b1',
      name: 'Acme Plumbing',
      phone: '+1 208 555 0100',
      address: '1 Main St, Boise, ID 83702, USA',
      website_url: 'https://acme.example',
    })
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('saves cleared fields as empty strings instead of dropping them', async () => {
    render(<LeadEditDialog open onOpenChange={onOpenChange} business={business} />)

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Website URL'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith({
      id: 'b1',
      name: '',
      phone: '',
      address: '',
      website_url: '',
    })
  })

  it('keeps the dialog open and shows the error when the save is rejected', async () => {
    mutateAsync.mockRejectedValueOnce(new Error('Permission denied'))
    render(<LeadEditDialog open onOpenChange={onOpenChange} business={business} />)

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Permission denied')
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('disables Save while the save is pending', () => {
    hooks.useUpdateBusiness.mockReturnValue({ mutateAsync, isPending: true })
    render(<LeadEditDialog open onOpenChange={onOpenChange} business={business} />)

    const save = screen.getByRole('button', { name: 'Saving…' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
  })
})
