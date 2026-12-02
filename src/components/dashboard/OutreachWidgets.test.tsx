// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

// The hooks are replaced, so each card is tested as it renders whatever the
// queries return: the table, the target line, the over/under words, the empty
// state, and the error line.
const hooks = vi.hoisted(() => ({
  useWeeklyOutreach: vi.fn(),
  useAppointments: vi.fn(),
  useDashboardTargets: vi.fn(),
}))

vi.mock('@/hooks/use-outreach-widgets', () => hooks)

import WeeklyOutreachWidget from './WeeklyOutreachWidget'
import AppointmentsWidget from './AppointmentsWidget'
import WidgetBoard from './WidgetBoard'

function ready<T>(data: T) {
  return { data, isLoading: false, error: null }
}

const targets = [
  { key: 'weekly_first_touches', value: 20 },
  { key: 'weekly_appointments', value: 3 },
]

beforeEach(() => {
  hooks.useWeeklyOutreach.mockReset()
  hooks.useAppointments.mockReset()
  hooks.useDashboardTargets.mockReset()
  hooks.useWeeklyOutreach.mockReturnValue(ready([]))
  hooks.useAppointments.mockReturnValue(ready([]))
  hooks.useDashboardTargets.mockReturnValue(ready(targets))
})

afterEach(cleanup)

describe('WeeklyOutreachWidget', () => {
  const rows = [
    { week_start: '2026-11-16', first_touches: 20, total_touches: 20 },
    { week_start: '2026-11-23', first_touches: 18, total_touches: 22 },
    { week_start: '2026-11-30', first_touches: 23, total_touches: 30 },
  ]

  it('prints the weeks newest first with first and total touches', () => {
    hooks.useWeeklyOutreach.mockReturnValue(ready(rows))
    render(<WeeklyOutreachWidget />)

    const weekCells = screen.getAllByRole('rowheader').map((cell) => cell.textContent)
    expect(weekCells).toEqual(['Nov 30', 'Nov 23', 'Nov 16'])
    expect(screen.getByText('30')).toBeTruthy()
    expect(screen.getByText('22')).toBeTruthy()
  })

  it('shows the first-touch target and the over, under and level text', () => {
    hooks.useWeeklyOutreach.mockReturnValue(ready(rows))
    render(<WeeklyOutreachWidget />)

    expect(screen.getByText(/Target is 20 first touches a week/)).toBeTruthy()
    expect(screen.getByText('3 over target')).toBeTruthy()
    expect(screen.getByText('2 under target')).toBeTruthy()
    expect(screen.getByText('On target')).toBeTruthy()
    // The target cell repeats for every week.
    expect(screen.getAllByText('20').length).toBeGreaterThanOrEqual(3)
  })

  it('says the target is not set instead of comparing against zero', () => {
    hooks.useWeeklyOutreach.mockReturnValue(ready(rows))
    hooks.useDashboardTargets.mockReturnValue(ready([]))
    render(<WeeklyOutreachWidget />)

    expect(screen.getByText(/Target is not set/)).toBeTruthy()
    expect(screen.getAllByText('Not set').length).toBe(3)
    expect(screen.getAllByText('No target set').length).toBe(3)
  })

  it('says No data yet when every week is empty', () => {
    hooks.useWeeklyOutreach.mockReturnValue(
      ready([{ week_start: '2026-11-30', first_touches: 0, total_touches: 0 }]),
    )
    render(<WeeklyOutreachWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('says loading and then the error, never a fake total', () => {
    hooks.useWeeklyOutreach.mockReturnValue({ data: undefined, isLoading: true, error: null })
    const { rerender } = render(<WeeklyOutreachWidget />)
    expect(screen.getByText('Loading...')).toBeTruthy()

    hooks.useWeeklyOutreach.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('nope'),
    })
    rerender(<WeeklyOutreachWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('AppointmentsWidget', () => {
  const rows = [
    { week_start: '2026-11-16', appointments: 1 },
    { week_start: '2026-11-23', appointments: 3 },
    { week_start: '2026-11-30', appointments: 4 },
  ]

  it('prints the appointments per week against the target', () => {
    hooks.useAppointments.mockReturnValue(ready(rows))
    render(<AppointmentsWidget />)

    const weekCells = screen.getAllByRole('rowheader').map((cell) => cell.textContent)
    expect(weekCells).toEqual(['Nov 30', 'Nov 23', 'Nov 16'])
    expect(screen.getByText(/Target is 3 appointments a week/)).toBeTruthy()
    expect(screen.getByText('1 over target')).toBeTruthy()
    expect(screen.getByText('On target')).toBeTruthy()
    expect(screen.getByText('2 under target')).toBeTruthy()
  })

  it('says No data yet when no appointment was booked', () => {
    hooks.useAppointments.mockReturnValue(ready([{ week_start: '2026-11-30', appointments: 0 }]))
    render(<AppointmentsWidget />)
    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the error line when the read fails', () => {
    hooks.useAppointments.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('no function'),
    })
    render(<AppointmentsWidget />)
    expect(screen.getByRole('alert').textContent).toBe('Could not load this card.')
  })
})

describe('registry wiring', () => {
  it('renders both outreach bodies inside their board cards', async () => {
    hooks.useWeeklyOutreach.mockReturnValue(
      ready([{ week_start: '2026-11-30', first_touches: 23, total_touches: 30 }]),
    )
    hooks.useAppointments.mockReturnValue(ready([{ week_start: '2026-11-30', appointments: 4 }]))

    render(
      <WidgetBoard
        board={[
          { key: 'weekly_outreach', title: 'Weekly outreach', state: 'shown', position: 0 },
          { key: 'appointments', title: 'Appointments booked', state: 'shown', position: 1 },
        ]}
        onMove={vi.fn()}
        onSetState={vi.fn()}
        onUndo={vi.fn()}
      />,
    )

    // The bodies are lazy imports, so they appear after the first paint.
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="weekly_outreach"] table')).toBeTruthy(),
    )
    await waitFor(() =>
      expect(document.querySelector('article[data-widget="appointments"] table')).toBeTruthy(),
    )

    const weekly = document.querySelector('article[data-widget="weekly_outreach"]')
    expect(weekly?.querySelector('table')).toBeTruthy()
    expect(weekly?.textContent).toContain('3 over target')

    const appointments = document.querySelector('article[data-widget="appointments"]')
    expect(appointments?.querySelector('table')).toBeTruthy()
    expect(appointments?.textContent).toContain('1 over target')
  })
})
