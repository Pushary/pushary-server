import { describe, it, expect, vi } from 'vitest'
import { PusharyApiError } from './error'

describe('PusharyApiError', () => {
  // The whole point of extending Error: every consumer already shipped against
  // a plain Error, and a published SDK cannot break those on a patch bump.
  it('is still an Error, so existing catch blocks keep working', () => {
    const err = new PusharyApiError('Invalid or missing API key', { status: 401 })
    expect(err instanceof Error).toBeTruthy()
    expect(err instanceof PusharyApiError).toBeTruthy()
    expect(err.message).toBe('Invalid or missing API key')
    expect(err.name).toBe('PusharyApiError')
    expect(err.stack).toBeTruthy()
  })

  it('recognises an error thrown by a second copy of this package, and nothing else', async () => {
    vi.resetModules()
    const secondCopy = await import('./error')
    expect(secondCopy.PusharyApiError).not.toBe(PusharyApiError)
    const thrownElsewhere: unknown = new secondCopy.PusharyApiError('bad key', { status: 401 })
    expect(thrownElsewhere instanceof PusharyApiError).toBe(true)
    const own = new PusharyApiError('bad key', { status: 401 })
    expect(Object.assign(Object.create(Object.getPrototypeOf(own)), own) instanceof PusharyApiError).toBe(true)

    class NarrowerError extends PusharyApiError {}
    expect(thrownElsewhere instanceof NarrowerError).toBe(false)
    for (const other of [new Error('bad key'), { name: 'PusharyApiError', status: 401 }, null, undefined, 'bad key']) {
      expect(other instanceof PusharyApiError).toBe(false)
    }
  })

  it('carries the status a caller previously had to string-match for', () => {
    const err = new PusharyApiError('nope', { status: 429, statusText: 'Too Many Requests' })
    expect(err.status).toBe(429)
    expect(err.statusText).toBe('Too Many Requests')
  })

  it('classifies the three failures that need different handling', () => {
    const auth = new PusharyApiError('bad key', { status: 401 })
    expect(auth.isAuthError).toBe(true)
    expect(auth.isRateLimited).toBe(false)
    expect(auth.isServerError).toBe(false)

    // 403 is an auth failure too: a revoked key and a plan limit both mean
    // "stop and fix the credential", not "retry".
    expect(new PusharyApiError('forbidden', { status: 403 }).isAuthError).toBe(true)

    const limited = new PusharyApiError('slow down', { status: 429 })
    expect(limited.isRateLimited).toBe(true)
    expect(limited.isAuthError).toBe(false)

    const down = new PusharyApiError('boom', { status: 503 })
    expect(down.isServerError).toBe(true)
    expect(down.isAuthError).toBe(false)

    // A 400 is the caller's own fault and is none of the three.
    const bad = new PusharyApiError('bad argument', { status: 400 })
    expect(bad.isAuthError).toBe(false)
    expect(bad.isRateLimited).toBe(false)
    expect(bad.isServerError).toBe(false)
  })

  it('keeps the API code and raw body for anything the getters do not cover', () => {
    const err = new PusharyApiError('nope', {
      status: 422,
      code: 'subscriber_not_found',
      body: { error: 'nope', code: 'subscriber_not_found', hint: 'check the id' },
    })
    expect(err.code).toBe('subscriber_not_found')
    expect(err.body).toEqual({ error: 'nope', code: 'subscriber_not_found', hint: 'check the id' })
  })

  it('defaults statusText and leaves code undefined when the API sent neither', () => {
    const err = new PusharyApiError('HTTP 500', { status: 500 })
    expect(err.statusText).toBe('')
    expect(err.code).toBe(undefined)
    expect(err.body).toBe(undefined)
  })
})
