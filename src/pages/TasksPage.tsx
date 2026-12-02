import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { TaskBoard } from '@/components/tasks/TaskBoard'
import { TaskCard } from '@/components/tasks/TaskCard'
import { TaskDetail } from '@/components/tasks/TaskDetail'
import { TaskForm } from '@/components/tasks/TaskForm'
import { useTasks, useGenerateFromTemplates } from '@/hooks/use-tasks'
import type { Task } from '@/hooks/use-tasks'
import { taskCompany } from '@/lib/task-company'
import { cn } from '@/lib/utils'

export default function TasksPage() {
  const [formOpen, setFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  // Which task the read-only view is showing. Stored by id and resolved against
  // the live query so a status change shows without reopening the sheet.
  const [viewingTaskId, setViewingTaskId] = useState<number | null>(null)
  const [view, setView] = useState<'board' | 'byClient'>('board')
  const [generatedCount, setGeneratedCount] = useState<number | null>(null)
  const { data: tasks = [], isLoading, error } = useTasks()
  const generateTemplates = useGenerateFromTemplates()

  const viewingTask = viewingTaskId === null
    ? null
    : tasks.find((task) => task.id === viewingTaskId) ?? null

  function handleGenerateRecurring() {
    generateTemplates.mutate(undefined, {
      onSuccess: (count) => setGeneratedCount(count),
    })
  }

  function handleAdd() {
    setEditingTask(null)
    setFormOpen(true)
  }

  /** A card click opens the read-only task view, not the form. */
  function handleOpenTask(task: Task) {
    setViewingTaskId(task.id)
  }

  function handleEdit(task: Task) {
    setViewingTaskId(null)
    setEditingTask(task)
    setFormOpen(true)
  }

  function handleDetailClose(open: boolean) {
    if (!open) setViewingTaskId(null)
  }

  function handleFormClose(open: boolean) {
    setFormOpen(open)
    if (!open) setEditingTask(null)
  }

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex items-baseline justify-between mb-2">
        <div className="flex items-baseline gap-5">
          <div className="flex gap-4">
            <button
              onClick={() => setView('board')}
              className={cn(
                'text-sm pb-1 transition-colors',
                view === 'board'
                  ? 'text-pine-mid font-semibold border-b-2 border-pine-mid'
                  : 'text-text-tertiary hover:text-text-secondary'
              )}
            >
              Board
            </button>
            <button
              onClick={() => setView('byClient')}
              className={cn(
                'text-sm pb-0.5 transition-colors',
                view === 'byClient'
                  ? 'text-pine-mid font-medium border-b border-pine-mid'
                  : 'text-text-tertiary hover:text-text-secondary'
              )}
            >
              By Client
            </button>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={handleGenerateRecurring}
            disabled={generateTemplates.isPending}
            className="flex items-center gap-1.5 text-xs text-text-tertiary hover:text-text-secondary transition-colors disabled:opacity-50"
            title="Create due tasks from recurring templates"
          >
            <RefreshCw className={cn('h-3 w-3', generateTemplates.isPending && 'animate-spin')} />
            {generatedCount === null ? 'Generate recurring' : `Generated ${generatedCount}`}
          </button>
          <span className="font-mono text-xs text-text-tertiary">{tasks.length} tasks</span>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <span className="text-muted-foreground text-sm">Loading tasks…</span>
        </div>
      )}

      {error && (
        <div className="rounded-md bg-destructive/10 border border-destructive/20 p-4">
          <p className="text-sm text-destructive">Failed to load tasks. Check your connection.</p>
        </div>
      )}

      {!isLoading && !error && tasks.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <p className="text-muted-foreground text-sm">No tasks yet.</p>
          <button
            onClick={handleAdd}
            className="text-sm text-primary underline underline-offset-4 hover:no-underline"
          >
            Create your first task
          </button>
        </div>
      )}

      {!isLoading && !error && tasks.length > 0 && view === 'board' && (
        <TaskBoard tasks={tasks} onAdd={handleAdd} onEdit={handleOpenTask} />
      )}

      {!isLoading && !error && tasks.length > 0 && view === 'byClient' && (
        <div className="space-y-6">
          {Object.entries(
            tasks.reduce<Record<string, Task[]>>((acc, task) => {
              const key = taskCompany(task)?.name ?? 'Unassigned'
              ;(acc[key] ??= []).push(task)
              return acc
            }, {})
          )
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([clientName, clientTasks]) => (
              <div key={clientName}>
                <h3 className="font-serif text-sm font-bold text-text-secondary mb-1.5 pt-1">
                  {clientName}{' '}
                  <span className="font-sans font-mono font-normal text-xs text-text-tertiary">{clientTasks.length}</span>
                </h3>
                <div>
                  {clientTasks.map((task) => (
                    <TaskCard key={task.id} task={task} onEdit={handleOpenTask} />
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}

      <TaskDetail
        task={viewingTask}
        open={viewingTaskId !== null}
        onOpenChange={handleDetailClose}
        onEdit={handleEdit}
      />

      <TaskForm open={formOpen} onOpenChange={handleFormClose} task={editingTask} />
    </div>
  )
}
