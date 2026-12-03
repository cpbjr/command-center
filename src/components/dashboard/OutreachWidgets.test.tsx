// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

// The hooks are replaced, so each card is tested as it renders whatever the
// queries return: the calls bar, the single appointment figure, the empty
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
  { key: 'weekly_calls', value: 15 },
]

// Wednesday night in Denver: three weekdays elapsed, so 9 calls due, not 15.
const WEDNESDAY_NIGHT = new Date('2026-12-02T23:00:00-07:00')

beforeEach(() => {
  hooks.useWeeklyOutreach.mockReset()
  hooks.useAppointments.mockReset()
  hooks.useDashboardTargets.mockReset()
  hooks.useWeeklyOutreach.mockReturnValue(ready([]))
  hooks.useAppointments.mockReturnValue(ready([]))
  hooks.useDashboardTargets.mockReturnValue(ready(targets))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function barTrack(): HTMLElement {
  const track = screen.getByRole('img')
  expect(track.className).toContain('bg-cream')
  return track
}

function barFill(): HTMLElement {
  const fill = barTrack().firstElementChild as HTMLElement
  expect(fill.className).toContain('bg-pine-deep')
  return fill
}

describe('WeeklyOutreachWidget', () => {
  const rows = [
    { week_start: '2026-11-16', first_touches: 20, total_touches: 20, calls: 4 },
    { week_start: '2026-11-23', first_touches: 18, total_touches: 22, calls: 6 },
    { week_start: '2026-11-30', first_touches: 23, total_touches: 30, calls: 6 },
  ]

  it('fills a bar to calls over the pace and prints the counts under it', () => {
    vi.useFakeTimers()
    vi.setSystemTime(WEDNESDAY_NIGHT)
    hooks.useWeeklyOutreach.mockReturnValue(ready(rows))
    render(<WeeklyOutreachWidget />)

    expect(barTrack().getAttribute('aria-label')).toBe('6 calls made of 9 due today')
    expect(barFill().style.width).toBe('67%')
    expect(screen.getByText('6 of 9 due today')).toBeTruthy()
    expect(screen.getByText('Week target 15')).toBeTruthy()
  })

  it('shows no table and no first-touch sentence', () => {
    vi.useFakeTimers()
    vi.setSystemTime(WEDNESDAY_NIGHT)
    hooks.useWeeklyOutreach.mockReturnValue(ready(rows))
    render(<WeeklyOutreachWidget />)

    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText(/First touches/)).toBeNull()
    expect(screen.queryByText(/total touches/i)).toBeNull()
  })

  it('stops the fill at 100 when calls pass the pace and keeps the real counts', () => {
    vi.useFakeTimers()
    vi.setSystemTime(WEDNESDAY_NIGHT)
    hooks.useWeeklyOutreach.mockReturnValue(
      ready([{ week_start: '2026-11-30', first_touches: 1, total_touches: 1, calls: 12 }]),
    )
    render(<WeeklyOutreachWidget />)

    expect(barFill().style.width).toBe('100%')
    expect(screen.getByText('12 of 9 due today')).toBeTruthy()
  })

  it('prints Week target 15 when the weekly_calls row is missing', () => {
    vi.useFakeTimers()
    vi.setSystemTime(WEDNESDAY_NIGHT)
    hooks.useDashboardTargets.mockReturnValue(
      ready([{ key: 'weekly_first_touches', value: 20 }]),
    )
    hooks.useWeeklyOutreach.mockReturnValue(ready(rows))
    render(<WeeklyOutreachWidget />)

    expect(screen.getByText('Week target 15')).toBeTruthy()
  })

  it('prints the pace line even when no call was made', () => {
    vi.useFakeTimers()
    vi.setSystemTime(WEDNESDAY_NIGHT)
    hooks.useWeeklyOutreach.mockReturnValue(
      ready([{ week_start: '2026-11-30', first_touches: 0, total_touches: 0, calls: 0 }]),
    )
    render(<WeeklyOutreachWidget />)

    expect(barFill().style.width).toBe('0%')
    expect(screen.getByText('0 of 9 due today')).toBeTruthy()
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
    { week_start: '2026-11-30', appointments: 2 },
  ]

  it('shows this week count as the figure with a quiet label and no table', () => {
    vi.useFakeTimers()
    vi.setSystemTime(WEDNESDAY_NIGHT)
    hooks.useAppointments.mockReturnValue(ready(rows))
    render(<AppointmentsWidget />)

    expect(screen.getByText('2')).toBeTruthy()
    expect(screen.getByText('This week')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText(/appointments a week/)).toBeNull()
  })

  it('shows a real zero for this week when other weeks have appointments', () => {
    vi.useFakeTimers()
    vi.setSystemTime(WEDNESDAY_NIGHT)
    hooks.useAppointments.mockReturnValue(
      ready([{ week_start: '2026-11-23', appointments: 3 }]),
    )
    render(<AppointmentsWidget />)

    expect(screen.getByText('0')).toBeTruthy()
    expect(screen.getByText('This week')).toBeTruthy()
  })

  it('says No data yet when the view returned no rows', () => {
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
  it('renders both outreach bodies as a bar and a figure, never a table', async () => {
    hooks.useWeeklyOutreach.mockReturnValue(
      ready([{ week_start: '2026-11-30', first_touches: 23, total_touches: 30, calls: 4 }]),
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
      expect(
        document.querySelector('article[data-widget="weekly_outreach"] [role="img"]'),
      ).toBeTruthy(),
    )
    await waitFor(() =>
      expect(
        document.querySelector('article[data-widget="appointments"]')?.textContent,
      ).toContain('This week'),
    )

    const weekly = document.querySelector('article[data-widget="weekly_outreach"]')
    expect(weekly?.querySelector('table')).toBeNull()
    expect(weekly?.textContent).toContain('Week target 15')

    const appointments = document.querySelector('article[data-widget="appointments"]')
    expect(appointments?.querySelector('table')).toBeNull()
    expect(appointments?.textContent).toContain('This week')
  })
})
