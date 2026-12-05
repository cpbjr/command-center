import { describe, it, expect } from 'vitest'
import { shouldRetry } from './query-retry'

describe('shouldRetry', () => {
  it('does not retry a failed fetch', () => {
    expect(shouldRetry(0, new TypeError('Failed to fetch'))).toBe(false)
  })

  it('does not retry a network change', () => {
    expect(shouldRetry(0, new Error('net::ERR_NETWORK_CHANGED'))).toBe(false)
  })

  it('does not retry an offline error even after an earlier attempt', () => {
    expect(shouldRetry(1, new TypeError('Failed to fetch'))).toBe(false)
  })

  it('allows a first retry for any other error', () => {
    expect(shouldRetry(0, new Error('500'))).toBe(true)
  })

  it('stops after one retry for any other error', () => {
    expect(shouldRetry(1, new Error('500'))).toBe(false)
  })
})
