import { formatDateOnly } from '@/lib/format'
import { GATE_DATE, daysLeftToGate, isGateMet } from '@/lib/gate'
import { useGate } from '@/hooks/use-gate'

interface GateStripProps {
  today?: Date
}

// The standing gate: Denver days on the left, paying clients on the right.
// Loading clears both figures. A failed count reads Could not load.
export default function GateStrip({ today = new Date() }: GateStripProps) {
  const { payingClients, isLoading, error } = useGate()
  const days = daysLeftToGate(today)

  return (
    <section
      aria-label="Gate"
      className="grid grid-cols-2 gap-4 border-b border-border-light bg-parchment px-4 py-3 md:px-6"
    >
      <div className="min-w-0">
        <p
          data-testid="gate-days"
          className="font-serif text-[2rem] font-bold leading-none tabular-nums text-text-primary"
        >
          {isLoading ? '' : days}
        </p>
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
