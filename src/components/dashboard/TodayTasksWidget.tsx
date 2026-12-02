import { useTodayTasks } from '@/hooks/use-today-widgets'
import {
  dueLabel,
  hasTodayTasks,
  sortTodayTaskRows,
  taskStatusLabel,
} from '@/lib/today-widgets'

// Today's tasks: open tasks due today or earlier, oldest due date first, with
// the company when linked and a plain due label. No rows means No data yet.
export default function TodayTasksWidget() {
  const { data, isLoading, error } = useTodayTasks()
  const rows = sortTodayTaskRows(data ?? [])

  if (isLoading) {
    return <p className="mt-3 text-sm text-text-tertiary">Loading...</p>
  }

  if (error) {
    return (
      <p role="alert" className="mt-3 text-sm text-destructive">
        Could not load this card.
      </p>
    )
  }

  if (!hasTodayTasks(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Open tasks due today or earlier, oldest first</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Task
          </th>
          <th scope="col" className="py-1 font-medium">
            Company
          </th>
          <th scope="col" className="py-1 font-medium">
            Status
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            Due
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.task_id} className="border-b border-border-subtle last:border-0">
            <th scope="row" className="py-1 text-left font-normal text-text-primary">
              {row.title}
            </th>
            <td className="py-1 text-text-secondary">{row.company_name ?? 'No company'}</td>
            <td className="py-1 text-text-secondary">{taskStatusLabel(row.status)}</td>
            <td className="py-1 text-right whitespace-nowrap tabular-nums text-text-primary">
              {dueLabel(row.days_overdue)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
