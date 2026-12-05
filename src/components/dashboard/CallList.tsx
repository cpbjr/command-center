import { useCallList } from '@/hooks/use-call-list'
import { callReason } from '@/lib/call-list'
import { formatPhone } from '@/lib/format'

interface CallListProps {
  today?: Date
  onOpenLead: (id: string) => void
}

// Calls to make: three at most, in the order the rule gives. The name opens
// the lead sheet, the phone is a tel link, and the reason is one truncated line.
export default function CallList({ today = new Date(), onOpenLead }: CallListProps) {
  const { data, isLoading, error } = useCallList(today)
  const leads = data ?? []

  return (
    <section aria-labelledby="who-to-call">
      <h2 id="who-to-call" className="text-[1.2rem] font-semibold text-text-primary">
        Calls to Make
      </h2>

      {isLoading && <p className="mt-3 text-sm text-text-tertiary">Loading...</p>}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Could not load
        </p>
      )}

      {!isLoading && !error && leads.length === 0 && (
        <p className="mt-3 text-sm text-text-tertiary">No calls today</p>
      )}

      {!isLoading && !error && leads.length > 0 && (
        <ul className="mt-2 divide-y divide-border-subtle">
          {leads.map((lead) => (
            <li key={lead.id} className="flex min-h-11 items-center gap-3 py-2">
              <button
                type="button"
                onClick={() => onOpenLead(lead.id)}
                className="min-w-0 truncate text-left text-sm text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid"
              >
                {lead.name}
              </button>

              {lead.phone && lead.phone.trim() ? (
                <a
                  href={`tel:${lead.phone}`}
                  className="shrink-0 text-sm text-text-secondary hover:underline"
                >
                  {formatPhone(lead.phone)}
                </a>
              ) : (
                <span className="shrink-0 text-sm text-text-tertiary">No phone</span>
              )}

              <span className="min-w-0 flex-1 truncate text-right text-xs text-text-tertiary">
                {callReason(lead.lastTouchedOn, lead.createdAt, today)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
