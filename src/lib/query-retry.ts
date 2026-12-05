// TanStack Query retry policy. A network or offline failure is not retried:
// the browser changed networks and a burst of retries only repeats the same
// failure. Anything else gets one retry, then stops.
function isNetworkFailure(error: unknown): boolean {
  if (!error) return false
  if (error instanceof TypeError && /failed to fetch/i.test(error.message)) return true
  const message =
    typeof error === 'string'
      ? error
      : typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : ''
  return /failed to fetch/i.test(message) || message.includes('ERR_NETWORK_CHANGED')
}

export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isNetworkFailure(error)) return false
  return failureCount < 1
}
