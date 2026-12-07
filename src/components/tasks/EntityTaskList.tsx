import { useState } from 'react'
import { PlusIcon, Loader2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTasks, type Task } from '@/hooks/use-tasks'
import { TaskCard } from './TaskCard'
import { TaskDetail } from './TaskDetail'
import { TaskForm } from './TaskForm'

interface EntityTaskListProps {
  /** Business (lead) to scope tasks to, when the entity has a linked business. */
  businessId?: string | null
  /** Business name, forwarded to the task form as a default label. */
  businessName?: string
  /**
   * Contract to scope tasks to when there is no linked business. Clients pass
   * their contract id here (a client IS a wpa_contracts row, so client.id is the
   * contract id — no 1:1 assumption remains now that GBP tables FK to contracts).
   */
  contractId?: number
}

export function EntityTaskList({ businessId, businessName, contractId }: EntityTaskListProps) {
  // Prefer scoping by business_id; otherwise fall back to contract_id.
  const { data: tasks = [], isLoading } = useTasks(
    undefined,
    businessId ? undefined : contractId,
    businessId || undefined,
  )
  const [formOpen, setFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [viewingTaskId, setViewingTaskId] = useState<number | null>(null)

  const viewingTask = viewingTaskId === null
    ? null
    : tasks.find((task) => task.id === viewingTaskId) ?? null

  function handleAdd() {
    setEditingTask(null)
    setFormOpen(true)
  }

  /** A row click opens the read-only task view, not the form. */
  function handleOpenTask(task: Task) {
    setViewingTaskId(task.id)
  }

  function handleEdit(task: Task) {
    setViewingTaskId(null)
    setEditingTask(task)
    setFormOpen(true)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">
          {tasks.length} task{tasks.length !== 1 ? 's' : ''}
        </span>
        <Button size="sm" variant="outline" onClick={handleAdd}>
          <PlusIcon className="h-3.5 w-3.5 mr-1" /> Add Task
        </Button>
      </div>

      {isLoading && (
        <div className="flex justify-center py-6">
          <Loader2Icon className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {!isLoading && tasks.length === 0 && (
        <p className="text-sm text-center text-muted-foreground py-6">No tasks yet.</p>
      )}

      {tasks.map((task) => (
        <TaskCard key={task.id} task={task} onEdit={handleOpenTask} />
      ))}

      <TaskDetail
        task={viewingTask}
        open={viewingTaskId !== null}
        onOpenChange={(open) => { if (!open) setViewingTaskId(null) }}
        onEdit={handleEdit}
      />

      <TaskForm
        open={formOpen}
        onOpenChange={setFormOpen}
        task={editingTask}
        defaultContractId={contractId}
        defaultBusinessId={businessId || undefined}
        defaultBusinessName={businessName}
        origin={businessId ? 'business' : 'standalone'}
      />
    </div>
  )
}
