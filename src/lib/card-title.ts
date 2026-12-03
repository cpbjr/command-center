// Display-only Title Case for widget names.
//
// The catalog strings stay as they are, so no migration is needed: the card
// heading and the widget tray both run the name through here, which keeps one
// name on screen. Only the small joining words stay lower, and only when they
// are not the first word. A word that already carries a capital is left alone,
// so an acronym like MRR survives.

const LOWER_WORDS = new Set(['and', 'by', 'of', 'the', 'a', 'an', 'for', 'to', 'in'])

export function toTitleCase(value: string): string {
  if (!value) return ''
  return value
    .split(' ')
    .map((word, index) => {
      if (!word) return word
      const lower = word.toLowerCase()
      if (index > 0 && LOWER_WORDS.has(lower)) return lower
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(' ')
}
