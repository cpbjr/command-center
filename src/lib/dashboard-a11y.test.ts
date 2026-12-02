import { describe, it, expect } from 'vitest'
import {
  dragInstructions,
  announceDragStart,
  announceDragOver,
  announceDrop,
  announceCancel,
} from './dashboard-a11y'

// The screen-reader strings are a contract: the DndContext accessibility prop
// reads them directly, so the exact wording is asserted here.
describe('dashboard-a11y', () => {
  it('describes how to start, move and drop with the keyboard', () => {
    const instructions = dragInstructions()
    expect(instructions).toContain('Space')
    expect(instructions).toContain('arrow keys')
    expect(instructions).toContain('Escape')
  })

  it('announces a drag start with the widget title', () => {
    expect(announceDragStart('Quiet leads')).toBe('Dashboard: Quiet leads picked up.')
  })

  it('announces a position with a 1-based position and the total', () => {
    expect(announceDragOver('Quiet leads', 3, 10)).toBe(
      'Dashboard: Quiet leads, position 3 of 10',
    )
  })

  it('announces a drop with a 1-based position and the total', () => {
    expect(announceDrop('Quiet leads', 3, 10)).toBe(
      'Dashboard: Quiet leads dropped at position 3 of 10',
    )
  })

  it('announces a cancelled drag with the widget title', () => {
    expect(announceCancel('Quiet leads')).toBe('Dashboard: Quiet leads move cancelled.')
  })
})
