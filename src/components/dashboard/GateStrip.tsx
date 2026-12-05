import { formatDateOnly } from '@/lib/format'
import { GATE_DATE, daysLeftToGate, gateProgress, isGateMet } from '@/lib/gate'
import { useGate } from '@/hooks/use-gate'

interface GateStripProps {
  today?: Date
}

const RING_SIZE = 56
const RING_RADIUS = 24
const RING_STROKE = 4
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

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

// The standing gate: Denver days on the left, paying clients on the right.
// Loading clears both figures. A failed count reads Could not load.
export default function GateStrip({ today = new Date() }: GateStripProps) {
  const { payingClients, isLoading, error } = useGate()
  const days = daysLeftToGate(today)
  const progress = gateProgress(today)
  const percent = Math.round(progress * 100)
  const dash = progress * RING_CIRCUMFERENCE
  const gateDate = gateLongDate()

  return (
    <section
      aria-label="Gate"
      className="grid grid-cols-2 gap-4 border-b border-border-light bg-parchment px-4 py-3 md:px-6"
    >
      <div className="min-w-0">
        <div
          role="img"
          aria-label={`${days} days left, ${percent} percent of the way to ${gateDate}`}
          className="relative size-14"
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
            className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums text-text-primary"
          >
            {isLoading ? '' : days}
          </p>
        </div>
        <p className="mt-1 text-xs text-text-secondary">Days left</p>
        <p className="text-xs text-text-tertiary">{formatDateOnly(GATE_DATE)}</p>
      </div>

      <div className="min-w-0">
        <p
          data-testid="gate-clients"
          className="font-serif text-[2rem] font-bold leading-none tabular-nums text-text-primary"
        >
          {isLoading ? '' : error ? 'Could not load' : `${Math.min(payingClients, 1)} of 1`}
        </p>
        <p className="mt-1 text-xs text-text-secondary">
          Paying clients
          {!isLoading && !error && isGateMet(payingClients) ? (
            <span className="text-needle"> Done</span>
          ) : null}
        </p>
      </div>
    </section>
  )
}
