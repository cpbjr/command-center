import { useState } from 'react'
import { PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ProjectCard } from './ProjectCard'
import { ProjectForm } from './ProjectForm'
import { ProjectDetail } from './ProjectDetail'
import { useProjects } from '@/hooks/use-projects'
import type { Project, ProjectStatus, ProjectCategory } from '@/hooks/use-projects'
import { isDueOrOverdue, isOnOrBeforeToday } from '@/lib/due'

// A project is in progress when it is active and its start date is today or
// earlier. That is a view over `active`, not a stored status.
type StatusFilter = 'all' | 'in_progress' | ProjectStatus

export function ProjectList() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('in_progress')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [dueFilter, setDueFilter] = useState<'due' | 'all'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)

  const queryStatus: ProjectStatus | undefined =
    statusFilter === 'in_progress' ? 'active' : statusFilter === 'all' ? undefined : statusFilter

  const { data: projects, isLoading } = useProjects({
    status: queryStatus,
    category: categoryFilter !== 'all' ? (categoryFilter as ProjectCategory) : undefined,
  })

  function handleAdd() {
    setSelectedProject(null)
    setFormOpen(true)
  }

  function handleCardClick(project: Project) {
    setDetailId(project.id)
  }

  function handleEditFromDetail() {
    const p = (projects ?? []).find((p) => p.id === detailId)
    if (p) {
      setSelectedProject(p)
      setFormOpen(true)
    }
  }

  function handleFormClose(open: boolean) {
    setFormOpen(open)
    if (!open) setSelectedProject(null)
  }

  // Detail view
  if (detailId != null) {
    return (
      <>
        <ProjectDetail
          projectId={detailId}
          onBack={() => setDetailId(null)}
          onEditProject={handleEditFromDetail}
        />
        <ProjectForm
          open={formOpen}
          onOpenChange={handleFormClose}
          project={selectedProject}
        />
      </>
    )
  }

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-semibold text-text-primary">Projects</h2>
        </div>
        <div className="mt-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-border" />
          ))}
        </div>
      </div>
    )
  }

  // Counts describe the rows on screen so the subtitle never disagrees with
  // the grid.
  const today = new Date()
  const allProjects = projects ?? []
  const visibleProjects = allProjects
    .filter(
      (project) =>
        statusFilter !== 'in_progress' ||
        (project.status === 'active' && isOnOrBeforeToday(project.start_date, today)),
    )
    .filter((project) => dueFilter === 'all' || isDueOrOverdue(project.due_date, today))
  const activeCount = visibleProjects.filter((p) => p.status === 'active').length
  const totalCount = visibleProjects.length

  return (
    <div className="p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-text-primary">Projects</h2>
          <p className="text-sm text-text-tertiary">
            {activeCount} active / {totalCount} total
          </p>
        </div>
        <Button onClick={handleAdd} size="sm">
          <PlusIcon className="mr-1 size-4" />
          Add Project
        </Button>
      </div>

      {/* Filters */}
      <div className="mt-4 flex flex-wrap gap-3">
        <Select
          value={statusFilter}
          onValueChange={(value) => setStatusFilter(value as StatusFilter)}
        >
          <SelectTrigger className="w-[150px]" aria-label="Status filter">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="in_progress">In progress</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="on_hold">On Hold</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>

        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            <SelectItem value="Client Work">Client Work</SelectItem>
            <SelectItem value="WPA Own">WPA Own</SelectItem>
            <SelectItem value="Infrastructure">Infrastructure</SelectItem>
            <SelectItem value="Marketing">Marketing</SelectItem>
          </SelectContent>
        </Select>

        <select
          aria-label="Due date filter"
          value={dueFilter}
          onChange={(event) => setDueFilter(event.target.value as 'due' | 'all')}
          className="min-h-[44px] w-[150px] rounded-[var(--radius-md)] border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-0 md:h-9"
        >
          <option value="due">Due &amp; overdue</option>
          <option value="all">All due dates</option>
        </select>
      </div>

      {visibleProjects.length === 0 ? (
        <div className="mt-12 text-center">
          <p className="text-text-secondary">
            {statusFilter !== 'all' || categoryFilter !== 'all' || dueFilter !== 'all'
              ? 'No projects match your filters.'
              : 'No projects yet. Create your first project.'}
          </p>
          <Button onClick={handleAdd} className="mt-4" variant="outline">
            <PlusIcon className="mr-1 size-4" />
            Add Project
          </Button>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleProjects.map((project) => (
            <ProjectCard key={project.id} project={project} onClick={handleCardClick} />
          ))}
        </div>
      )}

      <ProjectForm
        open={formOpen}
        onOpenChange={handleFormClose}
        project={selectedProject}
      />
    </div>
  )
}
