import { useReviewInbox } from '@/hooks/use-today-widgets'
import {
  formatDenverDate,
  hasReviewInbox,
  sortReviewInboxRows,
} from '@/lib/today-widgets'

// Review inbox: tasks waiting in review, oldest review first, with the company
// when linked. The date is when the task last changed, which is when review
// started. No rows means No data yet.
export default function ReviewInboxWidget() {
  const { data, isLoading, error } = useReviewInbox()
  const rows = sortReviewInboxRows(data ?? [])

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

  if (!hasReviewInbox(rows)) {
    return <p className="mt-3 text-sm text-text-tertiary">No data yet</p>
  }

  return (
    <table className="mt-3 w-full text-sm">
      <caption className="sr-only">Tasks in review, oldest first</caption>
      <thead>
        <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-text-tertiary">
          <th scope="col" className="py-1 font-medium">
            Task
          </th>
          <th scope="col" className="py-1 font-medium">
            Company
          </th>
          <th scope="col" className="py-1 text-right font-medium">
            In review since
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
            <td className="py-1 text-right whitespace-nowrap text-text-secondary">
              {formatDenverDate(row.entered_review_at)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
