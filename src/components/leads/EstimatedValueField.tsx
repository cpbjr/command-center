import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { useUpdateBusinessValue } from '@/hooks/use-businesses'

// The field id is stable so the visible label points at the one input.
const INPUT_ID = 'estimated-monthly-value'

interface EstimatedValueFieldProps {
  businessId: string
  value: number | null
}

// One optional line on the lead sheet. The number saves on blur through the
// same wpa_businesses update the other fields use. An emptied field saves null,
// so "not set" stays distinguishable from 0.
export function EstimatedValueField({ businessId, value }: EstimatedValueFieldProps) {
  const updateValue = useUpdateBusinessValue()
  // null means "not edited here", which shows the stored value. A draft is the
  // text the person is typing.
  const [draft, setDraft] = useState<string | null>(null)
  const stored = value === null ? '' : String(value)
  const shown = draft ?? stored

  function handleBlur() {
    const text = shown.trim()
    if (text === stored) {
      setDraft(null)
      return
    }

    const parsed = text === '' ? null : Number(text)
    if (parsed !== null && !Number.isFinite(parsed)) {
      setDraft(null)
      return
    }

    updateValue.mutate(
      { id: businessId, est_monthly_value: parsed },
      { onError: () => setDraft(null) },
    )
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={INPUT_ID} className="text-sm text-muted-foreground">
        Estimated monthly value ($)
      </label>
      <Input
        id={INPUT_ID}
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        placeholder="Not set"
        value={shown}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={handleBlur}
        className="h-11 w-36 md:h-7"
      />
      {updateValue.isError && (
        <span role="alert" className="text-xs text-destructive">
          Could not save.
        </span>
      )}
    </div>
  )
}
