import { describe, it, expect } from 'vitest'
import { taskCompany, lastActivity, otherOpenTasks, companyPatch } from './task-company'
import type { CompanyRow } from './task-company'

const UPPERKUTZ: CompanyRow = {
  id: 'biz-upperkutz',
  name: 'UpperKutz',
  lifecycle_stage: 'lead',
  gbp_primary_type: 'hair_salon',
}

const GIESLER: CompanyRow = {
  id: 'biz-giesler',
  name: "Giesler's",
  lifecycle_stage: 'client',
  gbp_primary_type: 'landscaper',
}

// A task row as the select returns it: direct company join, contract path join,
// or both. Fixture column names match the live wpa_businesses columns.
interface TaskFixture {
  id: number
  status: string
  wpa_businesses?: CompanyRow | null
  wpa_contracts?: { id?: number; wpa_businesses?: CompanyRow | null } | null
}

function task(overrides: Partial<TaskFixture>): TaskFixture {
  return { id: 1, status: 'todo', wpa_businesses: null, wpa_contracts: null, ...overrides }
}

describe('taskCompany', () => {
  it('returns the direct company when only wpa_businesses is set', () => {
    const t = task({ wpa_businesses: UPPERKUTZ, wpa_contracts: null })
    expect(taskCompany(t)).toEqual({
      id: 'biz-upperkutz',
      name: 'UpperKutz',
      stage: 'lead',
      type: 'hair_salon',
    })
  })

  it("returns the contract's company when only the contract path is set", () => {
    const t = task({
      wpa_businesses: null,
      wpa_contracts: { id: 7, wpa_businesses: GIESLER },
    })
    expect(taskCompany(t)).toEqual({
      id: 'biz-giesler',
      name: "Giesler's",
      stage: 'client',
      type: 'landscaper',
    })
  })

  it('prefers the direct company when both paths are set and differ', () => {
    const t = task({
      wpa_businesses: UPPERKUTZ,
      wpa_contracts: { id: 7, wpa_businesses: GIESLER },
    })
    expect(taskCompany(t)?.id).toBe('biz-upperkutz')
  })

  it('returns null for a task with neither path', () => {
    expect(taskCompany(task({}))).toBeNull()
    expect(taskCompany(task({ wpa_businesses: null, wpa_contracts: { id: 7, wpa_businesses: null } }))).toBeNull()
  })
})

describe('lastActivity', () => {
  const list = [
    { id: 1, occurred_at: '2026-11-20T10:00:00Z' },
    { id: 2, occurred_at: '2026-11-25T10:00:00Z' },
    { id: 3, occurred_at: '2026-11-22T10:00:00Z' },
    { id: 4, occurred_at: '2026-11-26T10:00:00Z' },
    { id: 5, occurred_at: '2026-11-21T10:00:00Z' },
  ]

  it('returns the 3 newest of 5 in newest-first order', () => {
    expect(lastActivity(list, 3).map((a) => a.id)).toEqual([4, 2, 3])
  })

  it('returns [] for an empty list and does not mutate the input', () => {
    const copy = [...list]
    expect(lastActivity([], 3)).toEqual([])
    expect(lastActivity(null, 3)).toEqual([])
    lastActivity(list, 3)
    expect(list).toEqual(copy)
  })
})

describe('otherOpenTasks', () => {
  const all = [
    task({ id: 10, status: 'todo', wpa_businesses: UPPERKUTZ }),
    task({ id: 11, status: 'done', wpa_businesses: UPPERKUTZ }),
    task({ id: 12, status: 'blocked', wpa_contracts: { id: 7, wpa_businesses: UPPERKUTZ } }),
    task({ id: 13, status: 'in_progress', wpa_businesses: GIESLER }),
  ]

  it('drops done tasks, the current task, and other companies', () => {
    const ids = otherOpenTasks(all, 'biz-upperkutz', 10).map((t) => t.id)
    expect(ids).toEqual([12])
  })

  it('keeps the direct and contract paths of the same company', () => {
    const ids = otherOpenTasks(all, 'biz-upperkutz', 99).map((t) => t.id)
    expect(ids).toEqual([10, 12])
  })

  it('returns [] when the only match is the current task', () => {
    expect(otherOpenTasks(all, 'biz-giesler', 13)).toEqual([])
  })
})

// The Company picker writes both columns. A picker that the user never touched
// must not rewrite the row, so a contract-only task stays contract-only.
describe('companyPatch', () => {
  it('leaves an untouched picker on a contract-only task alone', () => {
    const current = { business_id: null, contract_id: 7 }
    expect(companyPatch(current, 'biz-giesler', 'biz-giesler')).toEqual({
      business_id: null,
      contract_id: 7,
    })
  })

  it('leaves an untouched picker on a company task alone', () => {
    const current = { business_id: 'biz-upperkutz', contract_id: 12 }
    expect(companyPatch(current, 'biz-upperkutz', 'biz-upperkutz')).toEqual({
      business_id: 'biz-upperkutz',
      contract_id: 12,
    })
  })

  it('links the picked company and drops the contract on a contract-only task', () => {
    expect(companyPatch({ business_id: null, contract_id: 7 }, 'biz-upperkutz', 'biz-giesler')).toEqual({
      business_id: 'biz-upperkutz',
      contract_id: null,
    })
  })

  it('links the newly picked company and drops the old contract', () => {
    expect(companyPatch({ business_id: 'biz-giesler', contract_id: 7 }, 'biz-upperkutz', 'biz-giesler')).toEqual({
      business_id: 'biz-upperkutz',
      contract_id: null,
    })
  })

  it('clears both links when the picker is cleared', () => {
    expect(companyPatch({ business_id: 'biz-upperkutz', contract_id: 7 }, null, 'biz-upperkutz')).toEqual({
      business_id: null,
      contract_id: null,
    })
    expect(companyPatch({ business_id: null, contract_id: 7 }, null, 'biz-giesler')).toEqual({
      business_id: null,
      contract_id: null,
    })
  })

  it('keeps the defaults of a new task opened from a client page', () => {
    expect(companyPatch({ business_id: null, contract_id: 7 }, null, null)).toEqual({
      business_id: null,
      contract_id: 7,
    })
    expect(companyPatch({ business_id: 'biz-giesler', contract_id: 7 }, 'biz-giesler', 'biz-giesler')).toEqual({
      business_id: 'biz-giesler',
      contract_id: 7,
    })
  })
})
