// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

// The save hook is replaced, so the test reads the payload this field sends.
const hooks = vi.hoisted(() => ({ useUpdateBusinessValue: vi.fn() }))

vi.mock('@/hooks/use-businesses', () => hooks)

import { EstimatedValueField } from './EstimatedValueField'

const mutate = vi.fn()

beforeEach(() => {
  mutate.mockReset()
  hooks.useUpdateBusinessValue.mockReset()
  hooks.useUpdateBusinessValue.mockReturnValue({ mutate, isError: false })
})

afterEach(cleanup)

function input() {
  return screen.getByLabelText('Estimated monthly value ($)') as HTMLInputElement
}

describe('EstimatedValueField', () => {
  it('shows the stored value and an empty field when it is not set', () => {
    const { rerender } = render(<EstimatedValueField businessId="b1" value={1000} />)
    expect(input().value).toBe('1000')

    rerender(<EstimatedValueField businessId="b1" value={null} />)
    expect(input().value).toBe('')
    expect(input().placeholder).toBe('Not set')
  })

  it('saves a typed number on blur through the business update', () => {
    render(<EstimatedValueField businessId="b1" value={null} />)

    fireEvent.change(input(), { target: { value: '2500' } })
    fireEvent.blur(input())

    expect(mutate).toHaveBeenCalledTimes(1)
    expect(mutate).toHaveBeenCalledWith(
      { id: 'b1', est_monthly_value: 2500 },
      expect.any(Object),
    )
  })

  it('saves null when the field is emptied', () => {
    render(<EstimatedValueField businessId="b1" value={1000} />)

    fireEvent.change(input(), { target: { value: '' } })
    fireEvent.blur(input())

    expect(mutate).toHaveBeenCalledWith(
      { id: 'b1', est_monthly_value: null },
      expect.any(Object),
    )
  })

  it('does not save when the value did not change', () => {
    render(<EstimatedValueField businessId="b1" value={1000} />)

    fireEvent.blur(input())

    expect(mutate).not.toHaveBeenCalled()
  })

  it('shows the save error line without losing the field', () => {
    hooks.useUpdateBusinessValue.mockReturnValue({ mutate, isError: true })
    render(<EstimatedValueField businessId="b1" value={1000} />)

    expect(screen.getByRole('alert').textContent).toBe('Could not save.')
    expect(input().value).toBe('1000')
  })
})
