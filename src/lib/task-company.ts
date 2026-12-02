import type { LifecycleStage } from './lifecycle'

// A company as the task select joins it. Column names match the live
// wpa_businesses columns so a fixture and a real row have the same shape.
export interface CompanyRow {
  id: string
  name: string
  lifecycle_stage: LifecycleStage
  gbp_primary_type: string
}

// The two joins a task can carry a company on. Both are optional/nullable so a
// task with no company (or a failed join) is still a valid input.
export interface TaskCompanySource {
  wpa_businesses?: CompanyRow | null
  wpa_contracts?: { wpa_businesses?: CompanyRow | null } | null
}

export interface CompanyRef {
  id: string
  name: string
  stage: LifecycleStage
  type: string
}

function toRef(row: CompanyRow): CompanyRef {
  return {
    id: row.id,
    name: row.name,
    stage: row.lifecycle_stage,
    type: row.gbp_primary_type,
  }
}

/**
 * The company a task belongs to.
 * Direct link (business_id → wpa_businesses) wins over the legacy contract path
 * (contract_id → wpa_contracts → wpa_businesses). Null when neither is joined.
 */
export function taskCompany(task: TaskCompanySource | null | undefined): CompanyRef | null {
  const direct = task?.wpa_businesses
  if (direct) return toRef(direct)

  const viaContract = task?.wpa_contracts?.wpa_businesses
  if (viaContract) return toRef(viaContract)

  return null
}

export interface ActivityLike {
  occurred_at: string
}

/**
 * The n newest activity entries, newest first. Sorts defensively (the caller may
 * hand us an unsorted list) and never mutates the input.
 */
export function lastActivity<T extends ActivityLike>(
  list: readonly T[] | null | undefined,
  n: number,
): T[] {
  if (!list || list.length === 0 || n <= 0) return []
  return [...list]
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
    .slice(0, n)
}

export interface TaskWithCompany extends TaskCompanySource {
  id: number
  status: string
  business_id?: string | null
}

/**
 * Open tasks (status not done) for one company, minus the task being viewed.
 * Matches on either join path, falling back to business_id when the join is null.
 */
export function otherOpenTasks<T extends TaskWithCompany>(
  all: readonly T[] | null | undefined,
  businessId: string,
  exceptTaskId: number,
): T[] {
  if (!all || all.length === 0) return []
  return all.filter((task) => {
    if (task.id === exceptTaskId) return false
    if (task.status === 'done') return false
    const companyId = taskCompany(task)?.id ?? task.business_id ?? null
    return companyId === businessId
  })
}
