import type { LifecycleStage } from './lifecycle'
import { supabase } from './supabase'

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

// The two columns a task uses to point at a company. Both nullable: a task with
// no company at all is valid, and a contract-only task has contract_id only.
export interface TaskCompanyLink {
  business_id: string | null
  contract_id: number | null
}

/**
 * The company columns to write when the Company picker is submitted.
 *
 * `current` is what the row holds now (or the client-page defaults for a new
 * task). `initialBusinessId` is the company the picker opened on, which can come
 * from either join. An untouched picker returns `current` unchanged, so editing
 * a contract-only task does not silently rewrite its contract link. Picking a
 * company writes business_id and drops contract_id (a client is company plus
 * contract, and the direct link is the one the form owns now). Clearing writes
 * both null.
 */
export function companyPatch(
  current: TaskCompanyLink,
  pickedBusinessId: string | null,
  initialBusinessId: string | null,
): TaskCompanyLink {
  if (pickedBusinessId === initialBusinessId) {
    return { business_id: current.business_id, contract_id: current.contract_id }
  }
  if (!pickedBusinessId) {
    return { business_id: null, contract_id: null }
  }
  return { business_id: pickedBusinessId, contract_id: null }
}

/**
 * The business a contract belongs to, or null when the contract has none.
 * The create path's only extra read: a card made from a contract (or a project
 * that carries one) resolves its business through here.
 */
export async function contractBusinessId(contractId: number): Promise<string | null> {
  const { data, error } = await supabase
    .from('wpa_contracts')
    .select('business_id')
    .eq('id', contractId)
    .maybeSingle()

  if (error) throw error
  return data?.business_id ?? null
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
