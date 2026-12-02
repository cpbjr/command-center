// Screen-reader strings for the dashboard board. Pure functions so the DndContext
// accessibility prop and the tests share one source of wording.
//
// Position is always 1-based: a board of 10 items reports 1 through 10.

export function dragInstructions(): string {
  return 'Press Space or Enter to pick up a widget. Use the arrow keys to move it. Press Space or Enter to drop it, or Escape to cancel.'
}

export function announceDragStart(title: string): string {
  return `Dashboard: ${title} picked up.`
}

export function announceDragOver(title: string, position: number, total: number): string {
  return `Dashboard: ${title}, position ${position} of ${total}`
}

export function announceDrop(title: string, position: number, total: number): string {
  return `Dashboard: ${title} dropped at position ${position} of ${total}`
}

export function announceCancel(title: string): string {
  return `Dashboard: ${title} move cancelled.`
}
