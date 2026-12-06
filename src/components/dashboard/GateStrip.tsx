import { formatDateOnly } from '@/lib/format'
import { GATE_DATE, daysLeftToGate, gateProgress, isGateMet } from '@/lib/gate'
import {
  CALLS_DUE_PER_DAY,
  CALLS_STATE_LABEL,
  callsAriaLabel,
  callsCardClass,
  callsState,
} from '@/lib/calls-today'
import { useGate } from '@/hooks/use-gate'
import { useCallsToday } from '@/hooks/use-calls-today'
import { cn } from '@/lib/utils'

interface GateStripProps {
  today?: Date
}

const RING_SIZE = 56
const RING_RADIUS = 24
const RING_STROKE = 4
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

// Every card shares this shell, so the row reads as one strip of three.
const CARD_CLASS = 'min-w-0 rounded-lg border p-4 shadow-sm'

// The gate line in full, for the ring's label. Read as UTC parts because the
// gate is a date-only value, so no zone can shift it a day.
const longDateOnly = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
})

function gateLongDate(): string {
  const [year, month, day] = GATE_DATE.split('-').map(Number)
  return longDateOnly.format(new Date(Date.UTC(year, month - 1, day)))
}

// The top of Today and Sales: Denver days left, paying clients closed, and the
// calls logged today against the three-a-day pace. One row from sm up, stacked
// in this order on a phone. Finances shows none of it, so the caller decides
// whether to mount the strip.
export default function GateStrip({ today = new Date() }: GateStripProps) {
  const gate = useGate()
  const calls = useCallsToday(today)

  const days = daysLeftToGate(today)
  const progress = gateProgress(today)
  const percent = Math.round(progress * 100)
  const dash = progress * RING_CIRCUMFERENCE
  const gateDate = gateLongDate()

  const met = isGateMet(gate.payingClients)

  const callCount = calls.data ?? 0
  const callState = callsState(callCount, today)
  const callsFailed = Boolean(calls.error) && !calls.isLoading
  const callsColor = calls.isLoading || callsFailed ? callsCardClass('rest') : callsCardClass(callState)

  return (
    <section aria-label="Today at a glance" className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3">
      <article
        data-card="days-left"
        className={cn(CARD_CLASS, 'border-border-subtle bg-warmwhite text-text-primary')}
      >
        <h2 className="text-[1.2rem] font-semibold">Days left</h2>
        <div
          role="img"
          aria-label={`${days} days left, ${percent} percent of the way to ${gateDate}`}
          className="relative mt-2 size-14"
        >
          <svg
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            className="size-14 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              strokeWidth={RING_STROKE}
              stroke="currentColor"
              className="text-border-light"
            />
            <circle
              data-testid="gate-ring-arc"
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              strokeWidth={RING_STROKE}
              stroke="currentColor"
              strokeDasharray={`${dash} ${RING_CIRCUMFERENCE}`}
              className="text-pine-mid"
            />
          </svg>
          <p
            data-testid="gate-days"
            className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums"
          >
            {gate.isLoading ? '' : days}
          </p>
        </div>
        <p className="mt-1 text-xs text-text-tertiary">{formatDateOnly(GATE_DATE)}</p>
      </article>

      <article
        data-card="clients-closed"
        className={cn(
          CARD_CLASS,
          met ? 'border-transparent bg-signal-onpace text-white' : 'border-border-subtle bg-warmwhite text-text-primary',
        )}
      >
        <h2 className="text-[1.2rem] font-semibold">Clients closed</h2>
        <p
          data-testid="gate-clients"
          className="mt-1 font-serif text-[2rem] font-bold leading-none tabular-nums"
        >
          {gate.isLoading ? '' : gate.error ? 'Could not load' : `${Math.min(gate.payingClients, 1)} of 1`}
        </p>
        <p data-testid="gate-clients-state" className="mt-1 text-xs font-medium">
          {!gate.isLoading && !gate.error && met ? 'Done' : ''}
        </p>
      </article>

      <article
        data-card="calls-today"
        role="status"
        aria-label={
          calls.isLoading
            ? 'Calls today loading'
            : callsFailed
              ? `Could not load calls today`
              : callsAriaLabel(callCount, callState)
        }
        className={cn(CARD_CLASS, callsColor)}
      >
        <h2 className="text-[1.2rem] font-semibold">Calls made today</h2>
        <p
          data-testid="calls-today-count"
          className="mt-1 font-serif text-[2rem] font-bold leading-none tabular-nums"
        >
          {calls.isLoading || callsFailed ? '' : callCount}
        </p>
        <p className="mt-1 text-xs">of {CALLS_DUE_PER_DAY}</p>
        <p data-testid="calls-today-state" className="mt-1 text-xs font-medium">
          {calls.isLoading ? '' : callsFailed ? 'Could not load' : CALLS_STATE_LABEL[callState]}
        </p>
      </article>
    </section>
  )
}
