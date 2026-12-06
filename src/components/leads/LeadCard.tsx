import { StatusBadge } from './StatusBadge'
import { ScoreBadge } from './ScoreBadge'
import { type Business } from '@/hooks/use-businesses'
import { StarIcon } from 'lucide-react'
import { formatGbpType, gbpFacts, hasGbp } from '@/lib/gbp'

interface LeadCardProps {
  business: Business
  onClick: () => void
}

export function LeadCard({ business, onClick }: LeadCardProps) {
  const facts = gbpFacts(business)
  // The card has no room for a profile block: one type label, primary name
  // first as stored, otherwise the first stored Google category read as words.
  const typeLabel =
    facts.primaryType ??
    (facts.categories[0] ? formatGbpType(facts.categories[0]) : null)

  return (
    <button
      onClick={onClick}
      className="w-full bg-card p-4 text-left transition-all duration-300 active:bg-accent rounded-[var(--radius-lg)] border border-border-light hover:border-wpa-border hover:shadow-[0_4px_24px_rgba(26,51,40,0.04)] box-border overflow-hidden"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight truncate">{business.name}</p>
        </div>
        <ScoreBadge score={business.latest_score} className="shrink-0" />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusBadge stage={business.lifecycle_stage} className="shrink-0 scale-90 origin-top-left" />
        {typeLabel && (
          <span className="min-w-0 max-w-full truncate text-xs text-muted-foreground">
            {typeLabel}
          </span>
        )}
        {facts.rating != null && (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <StarIcon className="size-3 fill-amber-400 text-amber-400" />
            {facts.rating.toFixed(1)}
            {facts.reviewCount != null && (
              <span>({facts.reviewCount.toLocaleString()})</span>
            )}
          </span>
        )}
        {!hasGbp(facts) && (
          <span className="text-xs text-muted-foreground/70">No GBP</span>
        )}
      </div>
    </button>
  )
}
