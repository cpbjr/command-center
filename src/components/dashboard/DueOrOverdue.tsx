import { useState } from 'react'
import { useTodayTasks } from '@/hooks/use-today-widgets'
import { useTask } from '@/hooks/use-tasks'
import { TaskDetail } from '@/components/tasks/TaskDetail'
import { formatDateOnly } from '@/lib/format'
import { sortTodayTaskRows } from '@/lib/today-widgets'

interface DueOrOverdueProps {
  today?: Date
}

const denverFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Denver',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

// The date this list is for, as a date-only string the formatter reads without
// a zone shift.
function denverDateOnly(today: Date): string {
  const parts = denverFormat.formatToParts(today)
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')}`
}

// Due or overdue: one line per open task, earliest due date first. The date is
// shown as the date, never as a day count and never as the word Overdue.
export default function DueOrOverdue({ today = new Date() }: DueOrOverdueProps) {
  const { data, isLoading, error } = useTodayTasks()
  const [viewingTaskId, setViewingTaskId] = useState<number | null>(null)
  const { data: viewingTask } = useTask(viewingTaskId)
  const rows = sortTodayTaskRows(data ?? [])

  return (
    <section aria-labelledby="due-or-overdue">
      <p className="font-serif text-[2rem] font-bold leading-none tabular-nums text-text-primary">
        {formatDateOnly(denverDateOnly(today))}
      </p>
      <h2
        id="due-or-overdue"
        className="mt-1 text-[1.2rem] font-semibold text-text-primary"
      >
        Due or overdue
      </h2>

      {isLoading && <p className="mt-3 text-sm text-text-tertiary">Loading...</p>}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Could not load
        </p>
      )}

      {!isLoading && !error && rows.length === 0 && (
        <p className="mt-3 text-sm text-text-tertiary">None due</p>
      )}

      {!isLoading && !error && rows.length > 0 && (
        <ul className="mt-2 divide-y divide-border-subtle">
          {rows.map((row) => (
            <li key={row.task_id} className="flex min-h-11 items-center gap-3 py-2">
              <button
                type="button"
                onClick={() => setViewingTaskId(row.task_id)}
                className="min-w-0 flex-1 truncate text-left text-sm text-text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid"
              >
                {row.title}
              </button>
              <span className="shrink-0 text-sm tabular-nums text-text-secondary">
                {formatDateOnly(row.due_date)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <TaskDetail
        task={viewingTask ?? null}
        open={viewingTaskId !== null}
        onOpenChange={(open) => {
          if (!open) setViewingTaskId(null)
        }}
      />
    </section>
  )
}
