import { useEffect, useState } from 'react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { LeadDetail } from '@/components/leads/LeadDetail'
import { TaskForm } from './TaskForm'
import { useBusiness } from '@/hooks/use-businesses'
import { useBusinessContacts } from '@/hooks/use-contacts'
import { useActivity } from '@/hooks/use-activity'
import { useTaskEvents } from '@/hooks/use-task-events'
import {
  useTasks,
  useUpdateTask,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '@/hooks/use-tasks'
import { lastActivity, otherOpenTasks, taskCompany, type CompanyRef } from '@/lib/task-company'
import { STAGE_LABELS } from '@/lib/lifecycle'
import { formatDate, formatDateOnly, formatPhone } from '@/lib/format'
import { summaryText } from '@/lib/summary'
import {
  PhoneIcon,
  GlobeIcon,
  StarIcon,
  BuildingIcon,
  PencilIcon,
  XCircleIcon,
} from 'lucide-react'

interface TaskDetailProps {
  task: Task | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Close this view and open the task form for this task. Omit for read-only. */
  onEdit?: (task: Task) => void
  /** Review inbox only: approve this task. Omitted on the tasks page. */
  onApprove?: (taskId: number) => unknown
  /** Review inbox only: send this task back to bob. A blank note is refused. */
  onDeny?: (taskId: number, note: string) => unknown
  /** Review inbox only: the last approve or deny failure, shown in the sheet. */
  actionError?: string | null
}

// "veterinary_care" → "Veterinary Care" (same rule as LeadDetail's header)
function formatCategory(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  blocked: 'Blocked',
  review: 'Review',
  done: 'Done',
}

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 text-sm">
      <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-words">{children}</span>
    </div>
  )
}

/**
 * The company block. Mounted only when the task has a company, so its reads
 * (business row, contacts, activity, the company's tasks) never run for a task
 * without one and never run while the sheet is closed.
 */
function CompanyBlock({ company, taskId }: { company: CompanyRef; taskId: number }) {
  const [leadOpen, setLeadOpen] = useState(false)
  const { data: business, error: businessError } = useBusiness(company.id)
  const { data: contacts } = useBusinessContacts(company.id)
  const { data: activity } = useActivity(company.id)
  const { data: companyTasks } = useTasks(undefined, undefined, company.id)

  const firstContact = contacts?.[0] ?? null
  const recentActivity = lastActivity(activity, 3)
  const openTasks = otherOpenTasks(companyTasks ?? [], company.id, taskId)

  return (
    <>
      <section className="space-y-3 rounded-md border border-border-light p-3">
        <h3 className="section-eyebrow">Company</h3>

        {/* Name/stage/type come from the task join, so they survive a failed
            business read; only the detail rows below need the extra query. */}
        <div className="min-w-0">
          <p className="text-sm font-medium text-text-primary break-words">{company.name}</p>
          <div className="meta-rail mt-1">
            <span>{STAGE_LABELS[company.stage] ?? company.stage}</span>
            {company.type && <span>{formatCategory(company.type)}</span>}
          </div>
        </div>

        {businessError ? (
          <p className="text-sm text-destructive">Could not load company details.</p>
        ) : (
          <>
            <div className="space-y-1.5">
              {business?.rating != null && (
                <div className="flex items-center gap-2 text-sm">
                  <StarIcon className="size-4 shrink-0 fill-amber-400 text-amber-400" />
                  <span>
                    {business.rating.toFixed(1)} stars
                    {business.user_rating_count != null && (
                      <span className="text-muted-foreground ml-1">
                        ({business.user_rating_count.toLocaleString()} reviews)
                      </span>
                    )}
                  </span>
                </div>
              )}

              {business?.website_url && (
                <div className="flex min-w-0 items-start gap-2 text-sm">
                  <GlobeIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <a
                    href={business.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 hover:underline text-primary break-words [overflow-wrap:anywhere]"
                  >
                    {business.website_url.replace(/^https?:\/\//, '')}
                  </a>
                </div>
              )}

              {business?.phone && (
                <div className="flex min-w-0 items-start gap-2 text-sm">
                  <PhoneIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <a
                    href={`tel:${business.phone}`}
                    className="min-w-0 hover:underline text-primary break-words [overflow-wrap:anywhere]"
                  >
                    {formatPhone(business.phone)}
                  </a>
                </div>
              )}

              {firstContact && (
                <div className="flex min-w-0 items-start gap-2 text-sm">
                  <BuildingIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 break-words">
                    {firstContact.name}
                    {firstContact.role && (
                      <span className="text-muted-foreground ml-1">· {firstContact.role}</span>
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Last 3 activity entries */}
            <div className="space-y-1">
              <p className="font-mono text-[10px] tracking-wider text-text-tertiary uppercase">
                Latest activity
              </p>
              {recentActivity.length === 0 ? (
                <p className="text-sm text-muted-foreground">No activity yet</p>
              ) : (
                <ul className="space-y-1">
                  {recentActivity.map((entry) => (
                    <li key={entry.id} className="text-sm flex gap-2 min-w-0">
                      <span className="font-mono text-[10px] text-text-tertiary shrink-0 mt-1">
                        {formatDate(entry.occurred_at)}
                      </span>
                      <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                        {entry.summary}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Other open tasks for the company */}
            <div className="space-y-1">
              <p className="font-mono text-[10px] tracking-wider text-text-tertiary uppercase">
                Other open tasks
              </p>
              {openTasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">None</p>
              ) : (
                <ul className="space-y-1">
                  {openTasks.map((other) => (
                    <li key={other.id} className="text-sm flex items-center gap-2 min-w-0">
                      <span className="min-w-0 flex-1 break-words">{other.title}</span>
                      <span className="font-mono text-[10px] tracking-wider text-text-tertiary uppercase shrink-0">
                        {STATUS_LABELS[other.status] ?? other.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        <Button
          variant="outline"
          size="sm"
          className="h-11 md:h-7 text-xs"
          onClick={() => setLeadOpen(true)}
        >
          Open company
        </Button>
      </section>

      <LeadDetail business={business ?? null} open={leadOpen} onOpenChange={setLeadOpen} />
    </>
  )
}

export function TaskDetail({
  task,
  open,
  onOpenChange,
  onEdit,
  onApprove,
  onDeny,
  actionError,
}: TaskDetailProps) {
  const { data: events } = useTaskEvents(task?.id ?? null)
  const updateTask = useUpdateTask()
  const [denyOpen, setDenyOpen] = useState(false)
  const [denyNote, setDenyNote] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  // A save answers with the updated row, so the sheet shows the new title or
  // status even when the parent has not refetched yet.
  const [savedTask, setSavedTask] = useState<Task | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const shownTask = task && savedTask && savedTask.id === task.id ? savedTask : task
  const company = shownTask ? taskCompany(shownTask) : null
  const historyId = shownTask ? `task-history-${shownTask.id}` : 'task-history'

  // A sheet reopened on another task starts with the deny form, the edit form
  // and history closed, and no stale save state.
  useEffect(() => {
    setDenyOpen(false)
    setDenyNote('')
    setHistoryOpen(false)
    setEditOpen(false)
    setSavedTask(null)
    setSaveError(null)
  }, [task?.id, open])

  function handleEdit(current: Task) {
    if (onEdit) {
      onEdit(current)
      return
    }
    setSaveError(null)
    setEditOpen(true)
  }

  function handleSaved(updated: Task) {
    setSavedTask(updated)
  }

  async function toggleComplete(current: Task) {
    const nextStatus: TaskStatus = current.status === 'done' ? 'todo' : 'done'
    setSaveError(null)
    try {
      const updated = await updateTask.mutateAsync({ id: current.id, status: nextStatus })
      setSavedTask({ ...current, ...(updated ?? {}), status: nextStatus })
    } catch {
      setSaveError(
        nextStatus === 'done'
          ? 'Could not mark this task complete.'
          : 'Could not reopen this task.',
      )
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="p-0 h-[92dvh] flex flex-col overflow-x-hidden sm:inset-y-0 sm:right-0 sm:left-auto sm:h-full sm:max-h-none sm:w-full sm:max-w-2xl xl:max-w-3xl sm:rounded-none sm:border-l"
      >
        {shownTask ? (
          <>
            <SheetHeader className="shrink-0 gap-0 border-b border-border-light bg-parchment/95 backdrop-blur px-5 pb-3 pt-0">
              <div className="drawer-grip sm:hidden" />
              <div className="flex items-start gap-3 pt-2">
                <div className="flex-1 min-w-0">
                  <SheetTitle className="font-serif text-xl font-normal leading-tight text-pine-deep break-words">
                    {shownTask.title}
                  </SheetTitle>
                  <SheetDescription asChild>
                    <div className="meta-rail mt-1.5 flex-wrap">
                      <span>{STATUS_LABELS[shownTask.status] ?? shownTask.status}</span>
                      <span>{PRIORITY_LABELS[shownTask.priority] ?? shownTask.priority}</span>
                      {shownTask.due_date && (
                        <span>Due {formatDateOnly(shownTask.due_date)}</span>
                      )}
                    </div>
                  </SheetDescription>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="min-h-[44px] min-w-[44px] shrink-0 text-muted-foreground"
                  onClick={() => onOpenChange(false)}
                  title="Close"
                >
                  <XCircleIcon className="size-5" />
                </Button>
              </div>

              {/* Edit and the status write stay in the header at every width. */}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-11 md:h-7 text-xs"
                  onClick={() => handleEdit(shownTask)}
                >
                  <PencilIcon className="size-3.5 mr-1" />
                  Edit
                </Button>
                <Button
                  size="sm"
                  className="h-11 md:h-7 text-xs"
                  disabled={updateTask.isPending}
                  onClick={() => toggleComplete(shownTask)}
                >
                  {updateTask.isPending
                    ? 'Saving…'
                    : shownTask.status === 'done'
                      ? 'Reopen'
                      : 'Mark complete'}
                </Button>
              </div>

              {saveError && (
                <p role="alert" className="pt-1 text-xs text-destructive">
                  {saveError}
                </p>
              )}
            </SheetHeader>

            <ScrollArea className="flex-1 min-h-0 min-w-0 overflow-x-hidden">
              <div className="min-w-0 p-5 space-y-6">
                {/* Summary first: the only body text, wraps, never clamped. */}
                <section className="space-y-2" aria-label="Summary">
                  <h3 className="section-eyebrow">Summary</h3>
                  <p
                    data-testid="task-summary"
                    className="text-sm leading-relaxed whitespace-pre-wrap break-words"
                  >
                    {summaryText(shownTask.summary)}
                  </p>
                </section>

                {/* Company block — only when the task is linked to a company */}
                {company && <CompanyBlock company={company} taskId={shownTask.id} />}

                {/* Task fields */}
                <section className="space-y-3">
                  <h3 className="section-eyebrow">Task</h3>
                  <Row label="Status">{STATUS_LABELS[shownTask.status] ?? shownTask.status}</Row>
                  <Row label="Priority">{PRIORITY_LABELS[shownTask.priority] ?? shownTask.priority}</Row>
                  <Row label="Due">
                    {shownTask.due_date
                      ? formatDateOnly(shownTask.due_date)
                      : <span className="text-muted-foreground">None</span>}
                  </Row>
                </section>

                {/* Review actions — inbox only; the tasks page passes neither. */}
                {(onApprove || onDeny) && (
                  <section className="space-y-3" aria-label="Review actions">
                    <h3 className="section-eyebrow">Review</h3>
                    <div className="flex flex-wrap gap-2">
                      {onApprove && (
                        <Button size="sm" variant="outline" onClick={() => onApprove(shownTask.id)}>
                          Approve
                        </Button>
                      )}
                      {onDeny && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setDenyOpen((current) => !current)}
                        >
                          Deny
                        </Button>
                      )}
                    </div>
                    {actionError && (
                      <p role="alert" className="text-xs text-destructive">
                        {actionError}
                      </p>
                    )}
                    {onDeny && denyOpen && (
                      <div className="space-y-2">
                        <label
                          htmlFor={`sheet-deny-${shownTask.id}`}
                          className="block text-xs text-text-tertiary"
                        >
                          A note is required so Bob knows what to change.
                        </label>
                        <textarea
                          id={`sheet-deny-${shownTask.id}`}
                          aria-label="Why send back"
                          value={denyNote}
                          onChange={(event) => setDenyNote(event.target.value)}
                          rows={2}
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                          placeholder="What needs to change?"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setDenyOpen(false)
                              setDenyNote('')
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            disabled={!denyNote.trim()}
                            onClick={() => onDeny(shownTask.id, denyNote)}
                          >
                            Send back
                          </Button>
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* One toggle for the long text: description, notes, events. */}
                <Button
                  variant="outline"
                  className="w-full h-11"
                  aria-expanded={historyOpen}
                  aria-controls={historyId}
                  onClick={() => setHistoryOpen((current) => !current)}
                >
                  {historyOpen ? 'Hide notes and history' : 'Notes and history'}
                </Button>

                {historyOpen && (
                  <div id={historyId} className="space-y-6" data-testid="task-history">
                    {shownTask.description && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">Description</p>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {shownTask.description}
                        </p>
                      </div>
                    )}
                    {shownTask.notes && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">Notes</p>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {shownTask.notes}
                        </p>
                      </div>
                    )}
                    {events && events.length > 0 && (
                      <section className="space-y-2">
                        <h3 className="section-eyebrow">Events</h3>
                        <ul className="space-y-2">
                          {events.map((event) => (
                            <li key={event.id} className="text-sm space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] tracking-wider text-text-tertiary uppercase">
                                  {event.actor} · {event.kind}
                                </span>
                                <span className="font-mono text-[10px] text-text-tertiary">
                                  {formatDate(event.created_at)}
                                </span>
                              </div>
                              {event.body && <p className="leading-relaxed break-words [overflow-wrap:anywhere]">{event.body}</p>}
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                    {!shownTask.description && !shownTask.notes && (!events || events.length === 0) && (
                      <p className="text-sm text-muted-foreground">
                        No notes, description or events yet
                      </p>
                    )}
                  </div>
                )}
              </div>
            </ScrollArea>

            {/* The sheet owns Edit. Pages that pass onEdit keep their own form;
                every other call site gets the same form inside the sheet. */}
            {!onEdit && editOpen && (
              <TaskForm
                open={editOpen}
                onOpenChange={setEditOpen}
                task={shownTask}
                onSaved={handleSaved}
              />
            )}
          </>
        ) : (
          <>
            <SheetTitle className="sr-only">Task</SheetTitle>
            <SheetDescription className="sr-only">Loading the task.</SheetDescription>
            <div className="flex h-40 items-center justify-center text-muted-foreground text-sm">
              Select a task to view details
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
