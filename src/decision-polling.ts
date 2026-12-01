import { PusharyApiError } from './error'

export const MIN_POLL_INTERVAL_MS = 1_000
const FIRST_RETRY_DELAY_MS = 500
const MAX_RETRY_DELAY_MS = 5_000

export const isTransientPollFailure = (error: unknown): boolean =>
  !(error instanceof PusharyApiError) || error.isRateLimited || error.isServerError

export const pendingPollDelayMs = (pollDurationMs: number): number =>
  Math.min(MIN_POLL_INTERVAL_MS, Math.max(0, MIN_POLL_INTERVAL_MS - pollDurationMs))

export const failedPollDelayMs = (error: unknown, consecutiveFailures: number): number => {
  const backoffMs = Math.min(MAX_RETRY_DELAY_MS, FIRST_RETRY_DELAY_MS * 2 ** (consecutiveFailures - 1))
  const retryAfterMs = error instanceof PusharyApiError ? error.retryAfterMs ?? 0 : 0
  return Math.max(backoffMs, retryAfterMs)
}

export const delayUntilAborted = (delayMs: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (delayMs <= 0 || signal.aborted) {
      resolve()
      return
    }
    const finish = (): void => {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timer = setTimeout(finish, delayMs)
    signal.addEventListener('abort', finish, { once: true })
  })
