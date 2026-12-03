import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useReviewInbox } from '@/hooks/use-today-widgets'
import { useTask, useUpdateTask } from '@/hooks/use-tasks'
import { useAddTaskEvent } from '@/hooks/use-task-events'
import { TaskDetail } from '@/components/tasks/TaskDetail'
import { Button } from '@/components/ui/button'
import { queryKeys } from '@/lib/query-keys'
import {
  formatDenverDate,
  hasReviewInbox,
  sortReviewInboxRows,
} from '@/lib/today-widgets'

type EditorMode = 'deny' | 'note'

// Review inbox: tasks waiting in review, oldest review first, with the company
// when linked. A title opens the real TaskDetail sheet read-only. Approve,
// Deny and Note write through the existing task hooks. The note is a task
// event, never wpa_tasks.notes, and a deny cannot happen without one.
export default function ReviewInboxWidget() {
  const { data, isLoading, error } = useReviewInbox()
  const updateTask = useUpdateTask()
  const addEvent = useAddTaskEvent()
  const queryClient = useQueryClient()

  const [viewingTaskId, setViewingTaskId] = useState<number | null>(null)
  const [editor, setEditor] = useState<{ taskId: number; mode: EditorMode } | null>(null)
  const [note, setNote] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  const rows = sortReviewInboxRows(data ?? [])
  const { data: viewingTask } = useTask(viewingTaskId)
  const editingRow = editor ? rows.find((row) => row.task_id === editor.taskId) ?? null : null
  const busy = updateTask.isPending || addEvent.isPending

  function refresh() {
    // The task update clears tasks.all. These two dashboard views are separate
    // keys, so refresh them here or the row would linger after a decision.
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.reviewInbox() })
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.todayTasks() })
  }

  function closeEditor() {
    setEditor(null)
    setNote('')
    setActionError(null)
  }

  function openEditor(taskId: number, mode: EditorMode) {
    setEditor({ taskId, mode })
    setNote('')
    setActionError(null)
  }

  async function approve(taskId: number) {
    setActionError(null)
    try {
      await updateTask.mutateAsync({ id: taskId, status: 'done' })
      await addEvent.mutateAsync({
        task_id: taskId,
        actor: 'human',
        kind: 'comment',
        body: 'Approved.',
      })
      refresh()
      closeEditor()
    } catch {
      setActionError('Could not approve that task.')
    }
  }

  async function denyTask(taskId: number, rawNote: string): Promise<boolean> {
    const trimmed = rawNote.trim()
    if (!trimmed) {
      setActionError('A note is required to send a task back.')
      return false
    }

    setActionError(null)
    try {
      await updateTask.mutateAsync({ id: taskId, status: 'todo', assigned_to: 'bob' })
      await addEvent.mutateAsync({
        task_id: taskId,
        actor: 'human',
        kind: 'comment',
        body: `Sent back: ${trimmed}`,
      })
      refresh()
      return true
    } catch {
      setActionError('Could not save that note.')
      return false
    }
  }

  async function submitNote() {
    if (!editor) return

    // Deny is the same write from the list and from the sheet.
    if (editor.mode === 'deny') {
      if (await denyTask(editor.taskId, note)) closeEditor()
      return
    }

    const trimmed = note.trim()
    if (!trimmed) {
      setActionError('Write a note first.')
      return
    }

    setActionError(null)
    try {
      await addEvent.mutateAsync({
        task_id: editor.taskId,
        actor: 'human',
        kind: 'comment',
        body: trimmed,
      })
      refresh()
      closeEditor()
    } catch {
      setActionError('Could not save that note.')
    }
  }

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
    <>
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
            <th scope="col" className="py-1 text-right font-medium">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.task_id} className="border-b border-border-subtle last:border-0">
              <th scope="row" className="py-1 text-left font-normal">
                <button
                  type="button"
                  onClick={() => setViewingTaskId(row.task_id)}
                  aria-label={`Open ${row.title}`}
                  className="text-left text-text-primary hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine-mid"
                >
                  {row.title}
                </button>
              </th>
              <td className="py-1 text-text-secondary">{row.company_name ?? 'No company'}</td>
              <td className="py-1 text-right tabular-nums text-text-secondary">
                {formatDenverDate(row.entered_review_at)}
              </td>
              <td className="py-1">
                <div className="flex flex-wrap items-center justify-end gap-1">
                  <Button
                    size="xs"
                    variant="outline"
                    aria-label={`Approve ${row.title}`}
                    disabled={busy}
                    onClick={() => approve(row.task_id)}
                  >
                    Approve
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    aria-label={`Deny ${row.title}`}
                    disabled={busy}
                    onClick={() => openEditor(row.task_id, 'deny')}
                  >
                    Deny
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    aria-label={`Note ${row.title}`}
                    disabled={busy}
                    onClick={() => openEditor(row.task_id, 'note')}
                  >
                    Note
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {actionError && !editor && viewingTaskId === null && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {actionError}
        </p>
      )}

      {editor && editingRow && (
        <div className="mt-3 space-y-2 rounded-md border border-border-light p-3">
          <p className="text-xs font-medium text-text-secondary">
            {editor.mode === 'deny'
              ? `Send back "${editingRow.title}"`
              : `Note on "${editingRow.title}"`}
          </p>
          <label
            htmlFor={`review-note-${editingRow.task_id}`}
            className="block text-xs text-text-tertiary"
          >
            {editor.mode === 'deny'
              ? 'A note is required so Bob knows what to change.'
              : 'Note'}
          </label>
          <textarea
            id={`review-note-${editingRow.task_id}`}
            aria-label={`Note for ${editingRow.title}`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
            placeholder={editor.mode === 'deny' ? 'What needs to change?' : 'What is the note?'}
          />
          {actionError && (
            <p role="alert" className="text-xs text-destructive">
              {actionError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button size="xs" variant="ghost" onClick={closeEditor}>
              Cancel
            </Button>
            <Button
              size="xs"
              onClick={submitNote}
              disabled={!note.trim() || busy}
            >
              {editor.mode === 'deny' ? 'Send back' : 'Add note'}
            </Button>
          </div>
        </div>
      )}

      <TaskDetail
        task={viewingTask ?? null}
        open={viewingTaskId !== null}
        onOpenChange={(open) => {
          if (!open) setViewingTaskId(null)
        }}
        onApprove={approve}
        onDeny={denyTask}
        actionError={actionError}
      />
    </>
  )
}
