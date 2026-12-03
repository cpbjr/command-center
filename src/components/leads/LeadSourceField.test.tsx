// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

// The save hook is replaced, so the test reads the payload this field sends.
const hooks = vi.hoisted(() => ({ useUpdateBusinessLeadSource: vi.fn() }))

vi.mock('@/hooks/use-businesses', () => hooks)

import { LeadSourceField } from './LeadSourceField'

const mutate = vi.fn()

beforeEach(() => {
  mutate.mockReset()
  hooks.useUpdateBusinessLeadSource.mockReset()
  hooks.useUpdateBusinessLeadSource.mockReturnValue({ mutate, isError: false })
})

afterEach(cleanup)

function field() {
  return screen.getByLabelText('Lead source') as HTMLSelectElement
}

describe('LeadSourceField', () => {
  it('shows the stored lead source', () => {
    render(<LeadSourceField businessId="b1" value="referral" />)

    expect(field().value).toBe('referral')
    expect(field().selectedOptions[0]?.textContent).toBe('Referral')
  })

  it('shows the empty option when the lead source is unknown', () => {
    render(<LeadSourceField businessId="b1" value={null} />)

    expect(field().value).toBe('')
    expect(field().options).toHaveLength(7)
  })

  it('offers exactly the six values plus the empty option', () => {
    render(<LeadSourceField businessId="b1" value={null} />)

    const values = Array.from(field().options).map((o) => o.value)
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

  it('saves a picked value through the business update', () => {
    render(<LeadSourceField businessId="b1" value={null} />)

    fireEvent.change(field(), { target: { value: 'maps_scan' } })

    expect(mutate).toHaveBeenCalledTimes(1)
    expect(mutate).toHaveBeenCalledWith({ id: 'b1', lead_source: 'maps_scan' })
  })

  it('saves null when the empty option is picked', () => {
    render(<LeadSourceField businessId="b1" value="event" />)

    fireEvent.change(field(), { target: { value: '' } })

    expect(mutate).toHaveBeenCalledWith({ id: 'b1', lead_source: null })
  })

  it('does not save when the value did not change', () => {
    render(<LeadSourceField businessId="b1" value="event" />)

    fireEvent.change(field(), { target: { value: 'event' } })

    expect(mutate).not.toHaveBeenCalled()
  })

  it('shows the save error line without losing the field', () => {
    hooks.useUpdateBusinessLeadSource.mockReturnValue({ mutate, isError: true })
    render(<LeadSourceField businessId="b1" value="event" />)

    expect(screen.getByRole('alert').textContent).toBe('Could not save.')
    expect(field().value).toBe('event')
  })
})
