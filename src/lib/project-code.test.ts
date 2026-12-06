import { describe, expect, it } from 'vitest'
import { projectCode } from './project-code'

describe('projectCode', () => {
  it('prefixes the numeric project id with P', () => {
    expect(projectCode(13)).toBe('P13')
    expect(projectCode(7)).toBe('P7')
    expect(projectCode('13')).toBe('P13')
    expect(projectCode(0)).toBe('P0')
  })

  it('returns an empty string for a missing or bad id, never PNaN', () => {
    expect(projectCode(null)).toBe('')
    expect(projectCode(undefined)).toBe('')
    expect(projectCode('')).toBe('')
    expect(projectCode('abc')).toBe('')
    expect(projectCode(-3)).toBe('')
  })
})
