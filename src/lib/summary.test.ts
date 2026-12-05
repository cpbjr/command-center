import { describe, expect, it } from 'vitest'
import { SUMMARY_MAX_LINES, summaryText } from './summary'

describe('summaryText', () => {
  it('returns a trimmed value', () => {
    expect(summaryText('  Called the owner, wants a quote.  ')).toBe('Called the owner, wants a quote.')
  })

  it('falls back to No summary yet for null', () => {
    expect(summaryText(null)).toBe('No summary yet')
  })

  it('falls back to No summary yet for undefined', () => {
    expect(summaryText(undefined)).toBe('No summary yet')
  })

  it('falls back to No summary yet for an empty string', () => {
    expect(summaryText('')).toBe('No summary yet')
  })

  it('falls back to No summary yet for whitespace only', () => {
    expect(summaryText('   \n\t  ')).toBe('No summary yet')
  })

  it('keeps a 400 character summary intact', () => {
    const long = 'a'.repeat(400)
    expect(summaryText(long)).toBe(long)
  })

  it('keeps an internal newline', () => {
    expect(summaryText('line one\nline two')).toBe('line one\nline two')
  })
})

describe('SUMMARY_MAX_LINES', () => {
  it('is 3, for the write side only', () => {
    expect(SUMMARY_MAX_LINES).toBe(3)
  })
})
