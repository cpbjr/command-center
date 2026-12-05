// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const businessHooks = vi.hoisted(() => ({
  useConvertToClient: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
}))

vi.mock('@/hooks/use-businesses', () => businessHooks)

import { ConvertToClientDialog } from './ConvertToClientDialog'
import type { Business } from '@/hooks/use-businesses'

const business = { id: 'b1', name: 'Acme Plumbing' } as unknown as Business

afterEach(cleanup)

describe('ConvertToClientDialog', () => {
  it('names what the dialog does before a tier is picked', () => {
    render(<ConvertToClientDialog open onOpenChange={vi.fn()} business={business} />)

    expect(
      screen.getByText('Pick a service tier and monthly revenue to convert this lead into a client.'),
    ).toBeTruthy()
  })
})
