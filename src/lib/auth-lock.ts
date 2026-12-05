import { navigatorLock } from '@supabase/auth-js'

/**
 * The auth client's cross-tab lock. Supabase passes an acquire timeout (5 s by
 * default) and steals the lock with a warning when it expires. Passing -1 waits
 * for the holder instead, so a token refresh over a changing network finishes
 * before the next auth call starts.
 */
export function authLock<R>(
  name: string,
  _acquireTimeout: number,
  fn: () => Promise<R>,
): Promise<R> {
  // A browser without the Web Locks API (or a test DOM that exposes none) runs
  // the work directly. Supabase's own default falls back the same way.
  if (typeof globalThis.navigator?.locks?.request !== 'function') return fn()
  return navigatorLock(name, -1, fn)
}
