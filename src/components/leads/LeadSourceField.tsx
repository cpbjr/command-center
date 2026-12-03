import type { ChangeEvent } from 'react'
import { LEAD_SOURCE_LABELS, LEAD_SOURCE_VALUES, type LeadSource } from '@/lib/lead-source'
import { useUpdateBusinessLeadSource } from '@/hooks/use-businesses'

interface LeadSourceFieldProps {
  businessId: string
  value: LeadSource | null
}

// One optional company field, saved as soon as a value is picked. The empty
// option means unknown and saves null. Native select on purpose: it is the
// same one-tap control the task card status uses, and it needs no portal.
export function LeadSourceField({ businessId, value }: LeadSourceFieldProps) {
  const updateLeadSource = useUpdateBusinessLeadSource()
  const selectId = `lead-source-${businessId}`

  function handleChange(e: ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value === '' ? null : (e.target.value as LeadSource)
    if (next === value) return
    updateLeadSource.mutate({ id: businessId, lead_source: next })
  }

  return (
    <section className="space-y-1.5">
      <label htmlFor={selectId} className="section-eyebrow">
        Lead source
      </label>
      <select
        id={selectId}
        value={value ?? ''}
        onChange={handleChange}
        className="min-h-[44px] w-full min-w-0 rounded-[var(--radius-md)] border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0 md:h-9 md:text-sm dark:bg-input/30"
      >
        <option value="">Not set</option>
        {LEAD_SOURCE_VALUES.map((source) => (
          <option key={source} value={source}>
            {LEAD_SOURCE_LABELS[source]}
          </option>
        ))}
      </select>
      {updateLeadSource.isError && (
        <p role="alert" className="text-meta text-destructive">
          Could not save.
        </p>
      )}
    </section>
  )
}
