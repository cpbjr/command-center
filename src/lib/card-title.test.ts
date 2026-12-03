import { describe, expect, it } from 'vitest'
import { toTitleCase } from './card-title'

describe('toTitleCase', () => {
  it('capitalizes each word of a widget name', () => {
    expect(toTitleCase("Today's tasks")).toBe("Today's Tasks")
  })

  it('keeps the small joining words lower inside a name', () => {
    expect(toTitleCase('Profit and loss')).toBe('Profit and Loss')
    expect(toTitleCase('Revenue by client')).toBe('Revenue by Client')
  })

  it('capitalizes a joining word when it is the first word', () => {
    expect(toTitleCase('and then the report')).toBe('And Then the Report')
  })

  it('leaves a word that already carries a capital as it is', () => {
    expect(toTitleCase("Today's MRR")).toBe("Today's MRR")
  })

  it('returns an empty string for an empty name', () => {
    expect(toTitleCase('')).toBe('')
  })
})
