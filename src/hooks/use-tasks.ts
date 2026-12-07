import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/lib/database.types'
import { queryKeys } from '@/lib/query-keys'
import { PRIORITY_ORDER } from '@/lib/constants'
import { contractBusinessId, type CompanyRow } from '@/lib/task-company'

type TaskRow = Database['wpa']['Tables']['wpa_tasks']['Row']

export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskCategory = 'Client Work' | 'WPA Own' | 'Infrastructure' | 'Marketing' | 'Backlog'
export type TaskAssignee = 'human' | 'bob'

// Base columns from the generated row type, with domain enums narrowed and the
// selected join relations (wpa_contracts → wpa_businesses, wpa_businesses) added.
export type Task = Omit<
  TaskRow,
  'category' | 'status' | 'priority' | 'assigned_to' | 'is_template' | 'tags'
> & {
  category: TaskCategory
  status: TaskStatus
  priority: TaskPriority
  assigned_to: TaskAssignee
  is_template: boolean
  tags: string[]
  wpa_contracts: { id: number; wpa_businesses: CompanyRow | null } | null
  wpa_businesses: CompanyRow | null
}

interface TaskInsertFields {
  title: string
  description?: string | null
  category: TaskCategory
  status?: TaskStatus
  priority?: TaskPriority
  contract_id?: number | null
  business_id?: string | null
  project_id?: number | null
  due_date?: string | null
  is_template?: boolean
  recurrence_rule?: string | null
  tags?: string[]
  notes?: string | null
  summary?: string | null
  assigned_to?: TaskAssignee
  completed_at?: string | null
}

/**
 * A new task row.
 *
 * A task created from a surface that carries a business must carry that
 * business: the `business` variant requires a non-empty `business_id`. Every
 * other caller passes a plain object and stays standalone, which keeps every
 * unrelated screen compiling without a change.
 */
export type TaskInsert =
  | (TaskInsertFields & { origin: 'business'; business_id: string })
  | (TaskInsertFields & { origin?: 'standalone'; business_id?: string | null })

export type TaskUpdate = Partial<TaskInsertFields> & { id: number }

// One task by id, with the same joins as the list. The dashboard sheets open
// this instead of loading the whole task list.
export function useTask(taskId: number | null) {
  return useQuery<Task | null>({
    queryKey: queryKeys.tasks.detail(taskId),
    enabled: taskId != null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wpa_tasks')
        .select('*, wpa_contracts(id, wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)), wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)')
        .eq('id', taskId!)
        .maybeSingle()

      if (error) throw error
      return (data as Task | null) ?? null
    },
  })
}

export function useTasks(categoryFilter?: string, contractId?: number, businessId?: string) {
  return useQuery<Task[]>({
    queryKey: queryKeys.tasks.list(categoryFilter, contractId, businessId),
    queryFn: async () => {
      let query = supabase
        .from('wpa_tasks')
        .select('*, wpa_contracts(id, wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)), wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)')
        .eq('is_template', false)

      if (categoryFilter) {
        query = query.eq('category', categoryFilter)
      }

      if (contractId) {
        query = query.eq('contract_id', contractId)
      }

      if (businessId) {
        query = query.eq('business_id', businessId)
      }

      const { data, error } = await query.order('created_at', { ascending: false })

      if (error) throw error

      const tasks = (data as Task[]) ?? []

      return tasks.sort((a, b) => {
        const pa = PRIORITY_ORDER[a.priority] ?? 4
        const pb = PRIORITY_ORDER[b.priority] ?? 4
        return pa - pb
      })
    },
  })
}

export function useCreateTask() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (task: TaskInsert) => {
      // A business-origin card is only satisfied by being handed a business.
      // Deriving one here would let a caller forget and still pass, which is
      // exactly the leak this guard exists to stop.
      if (task.origin === 'business' && !task.business_id?.trim()) {
        throw new Error('A task created from a business must carry its business_id')
      }

      // The origin is a hint to this mutation, not a column.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { origin: _origin, ...row } = task
      const businessId = row.business_id?.trim()
        ? row.business_id
        : row.contract_id != null
          ? await contractBusinessId(row.contract_id)
          : null

      const { data, error } = await supabase
        .from('wpa_tasks')
        .insert({ ...row, business_id: businessId })
        .select('*, wpa_contracts(id, wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)), wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)')
        .single()

      if (error) throw error
      return data as Task
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all })
    },
  })
}

export function useUpdateTask() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...updates }: TaskUpdate) => {
      const payload: Record<string, unknown> = { ...updates }

      // Auto-set completed_at when marking done
      if (updates.status === 'done' && !('completed_at' in updates)) {
        payload.completed_at = new Date().toISOString()
      } else if (updates.status && updates.status !== 'done') {
        payload.completed_at = null
      }

      const { data, error } = await supabase
        .from('wpa_tasks')
        .update(payload)
        .eq('id', id)
        .select('*, wpa_contracts(id, wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)), wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)')
        .single()

      if (error) throw error
      return data as Task
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all })
      // The due/overdue and review inbox cards read their own views, outside
      // the tasks root, so a status write has to refresh them too or the row
      // lingers after a task is completed or reopened.
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.todayTasks() })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.reviewInbox() })
    },
  })
}

export function useDeleteTask() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase
        .from('wpa_tasks')
        .delete()
        .eq('id', id)

      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all })
    },
  })
}

function shouldGenerate(t: Task): boolean {
  if (!t.recurrence_rule) return false
  const last = t.last_generated_at ? new Date(t.last_generated_at) : null
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  if (!last) return true
  const lastDate = new Date(last)
  lastDate.setHours(0, 0, 0, 0)
  const daysSince = Math.floor((now.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24))
  switch (t.recurrence_rule) {
    case 'daily': return daysSince >= 1
    case 'weekly:1': return daysSince >= 7
    case 'weekly:2': return daysSince >= 3
    case 'weekly:3': return daysSince >= 2
    case 'monthly:1': return daysSince >= 30
    default: return false
  }
}

export function useTemplateTasks() {
  return useQuery<Task[]>({
    queryKey: queryKeys.tasks.templates(),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wpa_tasks')
        .select('*, wpa_contracts(id, wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)), wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)')
        .eq('is_template', true)
        .order('created_at', { ascending: false })

      if (error) throw error
      return (data as Task[]) ?? []
    },
  })
}

// Open (non-done) task counts grouped by contract, for the Clients board badges.
// Selects only contract_id for contract-linked, non-template, non-done tasks so
// we don't fetch every task row with its joins just to tally counts.
export function useOpenTaskCountsByContract() {
  return useQuery<Record<number, number>>({
    queryKey: queryKeys.tasks.openCountsByContract(),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wpa_tasks')
        .select('contract_id')
        .eq('is_template', false)
        .neq('status', 'done')
        .not('contract_id', 'is', null)

      if (error) throw error

      const counts: Record<number, number> = {}
      for (const row of data ?? []) {
        if (row.contract_id != null) {
          counts[row.contract_id] = (counts[row.contract_id] ?? 0) + 1
        }
      }
      return counts
    },
  })
}

export function useGenerateFromTemplates() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      const { data: templates, error: fetchError } = await supabase
        .from('wpa_tasks')
        .select('*, wpa_contracts(id, wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)), wpa_businesses(id, name, lifecycle_stage, gbp_primary_type)')
        .eq('is_template', true)
        .not('recurrence_rule', 'is', null)

      if (fetchError) throw fetchError

      const tasksToGenerate = ((templates as Task[]) ?? []).filter(shouldGenerate)
      let count = 0

      for (const template of tasksToGenerate) {
        // A template with no business but with a contract resolves through the
        // contract, the same way a card made from a contract does. One with
        // neither stays standalone. A project is never the source: a project
        // only reaches a business through its contract.
        const businessId = template.business_id
          ?? (template.contract_id != null
            ? await contractBusinessId(template.contract_id)
            : null)

        const newTask: TaskInsert = {
          title: template.title,
          description: template.description,
          category: template.category,
          status: 'todo',
          priority: template.priority,
          contract_id: template.contract_id,
          business_id: businessId,
          project_id: template.project_id,
          due_date: template.due_date,
          tags: template.tags,
          assigned_to: template.assigned_to,
          is_template: false,
        }

        const { error: insertError } = await supabase
          .from('wpa_tasks')
          .insert(newTask)

        if (insertError) throw insertError

        const { error: updateError } = await supabase
          .from('wpa_tasks')
          .update({ last_generated_at: new Date().toISOString() })
          .eq('id', template.id)

        if (updateError) throw updateError

        count++
      }

      return count
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all })
    },
  })
}
