// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const hooks = vi.hoisted(() => ({
  useActivity: vi.fn(),
  useAddActivity: vi.fn(),
}))

vi.mock('@/hooks/use-activity', () => ({
  useActivity: hooks.useActivity,
  useAddActivity: hooks.useAddActivity,
}))

import { ActivityFeed } from './ActivityFeed'

beforeEach(() => {
  hooks.useActivity.mockReset()
  hooks.useAddActivity.mockReset()
  hooks.useActivity.mockReturnValue({ data: [] })
  hooks.useAddActivity.mockReturnValue({ mutateAsync: vi.fn(), isPending: false })
})

afterEach(cleanup)

describe('ActivityFeed appointment logging', () => {
  it('shows an appointment with its scheduled date', () => {
    hooks.useActivity.mockReturnValue({
      data: [
        {
          id: 7,
          business_id: 'biz-1',
          type: 'appointment',
          summary: 'Booked the walkthrough',
          occurred_at: '2026-12-02T00:00:00Z',
          created_at: '2026-12-02T00:00:00Z',
          scheduled_for: '2026-12-05T18:00:00Z',
        },
      ],
    })

    render(<ActivityFeed businessId="biz-1" />)

    expect(screen.getByText('Appointment')).toBeTruthy()
    expect(screen.getByText('Booked the walkthrough')).toBeTruthy()
    expect(screen.getByText('Scheduled Dec 5, 2026')).toBeTruthy()
  })

  it('keeps the scheduled time field hidden while the type is note', () => {
    render(<ActivityFeed businessId="biz-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ Log Activity' }))

    expect(screen.queryByLabelText('Appointment time (optional)')).toBeNull()
    expect(screen.getByText('Log')).toBeTruthy()
  })

  it('shows the scheduled time field once appointment is picked', async () => {
    render(<ActivityFeed businessId="biz-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ Log Activity' }))

    fireEvent.pointerDown(screen.getByRole('combobox'), {
      button: 0,
      ctrlKey: false,
      pointerType: 'mouse',
    })
    const option = await screen.findByRole('option', { name: 'Appointment' })
    fireEvent.click(option)

    await waitFor(() =>
      expect(screen.getByLabelText('Appointment time (optional)')).toBeTruthy(),
    )
  })
})
