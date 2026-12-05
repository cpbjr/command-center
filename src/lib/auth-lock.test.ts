import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authLock } from './auth-lock'

type LockCallback = (lock: { name: string } | null) => Promise<unknown>

// A small Web Locks stand-in: one queue per lock name. A run waits for the
// previous run with the same name to settle, success or failure.
function makeLocks() {
  const tails = new Map<string, Promise<unknown>>()
  return {
    request: vi.fn((name: string, _options: unknown, callback: LockCallback) => {
      const previous = tails.get(name) ?? Promise.resolve()
      const run = previous.then(() => callback({ name }))
      tails.set(
        name,
        run.then(
          () => undefined,
          () => undefined,
        ),
      )
      return run
    }),
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

let locks: ReturnType<typeof makeLocks>

beforeEach(() => {
  locks = makeLocks()
  vi.stubGlobal('navigator', { locks })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('authLock', () => {
  it('waits for a slow first run before starting the second', async () => {
    const order: string[] = []
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })

    const first = authLock('wpa-auth', 5000, async () => {
      order.push('first-start')
      await firstGate
      order.push('first-end')
      return 'first'
    })
    const second = authLock('wpa-auth', 5000, async () => {
      order.push('second-start')
      return 'second'
    })

    await tick()
    expect(order).toEqual(['first-start'])

    releaseFirst()
    await expect(first).resolves.toBe('first')
    await expect(second).resolves.toBe('second')
    expect(order).toEqual(['first-start', 'first-end', 'second-start'])
  })

  it('releases the lock when the first run rejects', async () => {
    const first = authLock('wpa-auth-reject', 5000, async () => {
      throw new Error('refresh failed')
    })
    const second = authLock('wpa-auth-reject', 5000, async () => 'second ran')

    await expect(first).rejects.toThrow('refresh failed')
    await expect(second).resolves.toBe('second ran')
  })

  it('takes no acquire timeout, so a slow holder is waited on without a warning', async () => {
    const timer = vi.spyOn(globalThis, 'setTimeout')
    await expect(authLock('wpa-auth-timeout', 5000, async () => 'done')).resolves.toBe('done')
    expect(timer).not.toHaveBeenCalled()
    expect(locks.request).toHaveBeenCalledTimes(1)
    expect(locks.request.mock.calls[0][0]).toBe('wpa-auth-timeout')
  })
})
