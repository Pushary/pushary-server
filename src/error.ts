const SHARED_ERROR_BRAND = Symbol.for('@pushary/server/PusharyApiError')

const isBranded = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && SHARED_ERROR_BRAND in value

/**
 * Thrown for any non-2xx response from the API.
 *
 * Extends Error rather than replacing it, so every existing `catch (e)` that
 * reads `e.message` keeps working unchanged. What it adds is the thing callers
 * previously had to string-match the message for: an HTTP status they can branch
 * on. Telling a revoked key (401) apart from a plan limit (403), a bad argument
 * (400) and an outage (5xx) is the difference between "stop and re-authenticate"
 * and "retry in a minute", and message text is not a stable API to decide that on.
 */
export class PusharyApiError extends Error {
  static [Symbol.hasInstance](value: unknown): boolean {
    return this === PusharyApiError ? isBranded(value) : Function.prototype[Symbol.hasInstance].call(this, value)
  }

  /** HTTP status of the response that failed. */
  readonly status: number
  /** HTTP status text, when the runtime provides one. */
  readonly statusText: string
  /** The API's own machine-readable error code, when it sent one. */
  readonly code?: string
  /** The parsed response body, for anything the fields above do not cover. */
  readonly body?: unknown
  readonly retryAfterMs?: number
  readonly decisionId?: string

  constructor(
    message: string,
    init: {
      status: number
      statusText?: string
      code?: string
      body?: unknown
      retryAfterMs?: number
      decisionId?: string
    }
  ) {
    super(message)
    this.name = 'PusharyApiError'
    this.status = init.status
    this.statusText = init.statusText ?? ''
    this.code = init.code
    this.body = init.body
    this.retryAfterMs = init.retryAfterMs
    this.decisionId = init.decisionId
    // Restores the prototype chain so `err instanceof PusharyApiError` holds
    // even when this package is consumed as ES5-targeted CommonJS.
    Object.setPrototypeOf(this, PusharyApiError.prototype)
  }

  /** The key is missing, malformed, or revoked. Re-authenticate; do not retry. */
  get isAuthError(): boolean {
    return this.status === 401 || this.status === 403
  }

  /** Rate limited. Back off and retry. */
  get isRateLimited(): boolean {
    return this.status === 429
  }

  /** Server-side fault. Safe to retry an idempotent call. */
  get isServerError(): boolean {
    return this.status >= 500
  }
}

Object.defineProperty(PusharyApiError.prototype, SHARED_ERROR_BRAND, { value: true })

export const errorWithDecisionId = (error: unknown, decisionId: string): unknown => {
  if (!(error instanceof PusharyApiError)) return error
  const { message, status, statusText, code, body, retryAfterMs, stack } = error
  const identified = new PusharyApiError(message, { status, statusText, code, body, retryAfterMs, decisionId })
  identified.stack = stack
  return identified
}
