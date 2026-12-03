import { useTodayTasks } from '@/hooks/use-today-widgets'

// Today's tasks: one number, the count of open tasks due today or earlier from
// wpa.v_today_tasks. Done is already excluded by the view, a Blocked task due
// today still counts, and the view has no row cap, so the number is simply the
// length of the rows the hook returns. A successful empty read prints 0, never
// "No data yet". No list, no popup, no link to TaskDetail.
export default function TodayTasksWidget() {
  const { data, isLoading, error } = useTodayTasks()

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

  const count = data?.length ?? 0

  return (
    <p className="mt-3 font-serif text-[56px] font-bold leading-none tracking-tight tabular-nums text-text-primary">
      {count}
    </p>
  )
}
