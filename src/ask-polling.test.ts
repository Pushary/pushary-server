import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAdapterKernel } from './adapters'
import { createPusharyServer } from './client'
import { PusharyApiError } from './error'
import { parseRetryAfterMs } from './retry-after'

const RUNAWAY_POLLS = 50

type PollReply = () => Response | Promise<Response>

const PENDING = { decisionId: 'd1', status: 'pending', answered: false, value: null, type: 'confirm' }
const APPROVED = { ...PENDING, status: 'answered', answered: true, value: 'yes' }

const replyWith = (status: number, body: unknown, headers?: Record<string, string>): PollReply =>
  () => Response.json(body, { status, headers })
const networkFailure: PollReply = () => Promise.reject(new TypeError('fetch failed'))
const answered = replyWith(200, APPROVED)
const pending = replyWith(200, PENDING)
const longPoll = (seconds: number): PollReply => () =>
  new Promise((resolve) => setTimeout(() => resolve(Response.json(PENDING)), seconds * 1_000))

const stubDecision = (polls: readonly PollReply[], created: Record<string, unknown> = PENDING) => {
  const pollTimes: number[] = []
  const startedAt = Date.now()
  let creates = 0
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (init.method === 'POST') {
      creates += 1
      return Response.json(created)
    }
    const reply = polls[Math.min(pollTimes.length, polls.length - 1)]
    pollTimes.push(Date.now() - startedAt)
    if (pollTimes.length > RUNAWAY_POLLS) return Response.json({ error: 'runaway polling' }, { status: 400 })
    return new Promise<Response>((resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true })
      Promise.resolve(reply()).then(resolve, reject)
    })
  })
  return { pollTimes, creates: () => creates }
}

const client = () => createPusharyServer({ apiKey: 'pk_test.secret', baseUrl: 'https://invalid.test' })
const ask = (timeoutMs: number, signal?: AbortSignal) =>
  client().decisions.ask({ question: 'Go?', timeoutMs, signal })

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('ask survives transient poll failures', () => {
  it.each([
    ['a network failure', networkFailure],
    ['429', replyWith(429, { error: 'slow down' })],
    ['500', replyWith(500, {})],
    ['503', replyWith(503, {})],
    ['an unreadable body', () => new Response('<html>')],
  ])('keeps waiting for the same decision after %s', async (_name, failure) => {
    const server = stubDecision([failure, answered])
    const result = ask(10_000)
    await vi.advanceTimersByTimeAsync(500)
    expect(await result).toMatchObject({ decisionId: 'd1', approved: true })
    expect(server.creates()).toBe(1)
    expect(server.pollTimes).toEqual([0, 500])
  })

  it('returns the pending decision id, not approved, when failures last to the deadline', async () => {
    const server = stubDecision([networkFailure])
    const result = ask(10_000)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(await result).toEqual({
      decisionId: 'd1', status: 'pending', answered: false, value: null, type: 'confirm', approved: false,
    })
    expect(server.pollTimes).toEqual([0, 500, 1_500, 3_500, 7_500])
  })

  it('caps the backoff and restarts it after a good poll', async () => {
    const failures = Array.from({ length: 6 }, () => networkFailure)
    const server = stubDecision([...failures, pending, networkFailure, answered])
    const result = ask(60_000)
    await vi.advanceTimersByTimeAsync(60_000)
    expect((await result).approved).toBe(true)
    expect(server.pollTimes).toEqual([0, 500, 1_500, 3_500, 7_500, 12_500, 17_500, 18_500, 19_000])
  })

  it('waits for Retry-After before the next poll', async () => {
    const server = stubDecision([replyWith(429, {}, { 'Retry-After': '7' }), answered])
    const result = ask(30_000)
    await vi.advanceTimersByTimeAsync(7_000)
    expect((await result).approved).toBe(true)
    expect(server.pollTimes).toEqual([0, 7_000])
  })

  it('never lets Retry-After outlast the deadline', async () => {
    const server = stubDecision([replyWith(503, {}, { 'Retry-After': '3600' })])
    const result = ask(5_000)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(await result).toMatchObject({ decisionId: 'd1', status: 'pending', approved: false })
    expect(server.pollTimes).toEqual([0])
  })

  it('retries when one request times out before the ask deadline', async () => {
    const server = stubDecision([longPoll(100), answered])
    const result = ask(120_000)
    await vi.advanceTimersByTimeAsync(65_500)
    expect((await result).approved).toBe(true)
    expect(server.pollTimes).toEqual([0, 65_500])
  })

  it('rejects with the caller reason when cancelled between retries', async () => {
    const controller = new AbortController()
    const reason = new Error('owner stopped')
    const server = stubDecision([networkFailure])
    const result = ask(60_000, controller.signal)
    const assertion = expect(result).rejects.toBe(reason)
    await vi.advanceTimersByTimeAsync(700)
    controller.abort(reason)
    await assertion
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(server.pollTimes).toEqual([0, 500])
  })

  it('does not retry the create', async () => {
    const fetch = vi.fn(async () => Response.json({ error: 'down' }, { status: 503 }))
    vi.stubGlobal('fetch', fetch)
    await expect(ask(10_000)).rejects.toMatchObject({ status: 503, decisionId: undefined })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

it.each([400, 401, 403, 404])('throws %i at once, carrying the decision id', async (status) => {
  const server = stubDecision([replyWith(status, { error: 'refused', code: 'c1' })])
  const error: unknown = await ask(10_000).catch((thrown: unknown) => thrown)
  expect(error).toBeInstanceOf(PusharyApiError)
  expect(error).toMatchObject({
    status, message: 'refused', code: 'c1', body: { error: 'refused', code: 'c1' }, decisionId: 'd1',
  })
  expect(server.pollTimes).toEqual([0])
})

describe('poll pacing', () => {
  it('polls at most once a second when the server answers pending immediately', async () => {
    const server = stubDecision([pending])
    const result = ask(3_500)
    await vi.advanceTimersByTimeAsync(3_500)
    expect(await result).toMatchObject({ status: 'pending', approved: false })
    expect(server.pollTimes).toEqual([0, 1_000, 2_000, 3_000])
  })

  it('counts the time the poll took towards the interval', async () => {
    const server = stubDecision([longPoll(0.4), answered])
    const result = ask(10_000)
    await vi.advanceTimersByTimeAsync(1_000)
    expect((await result).approved).toBe(true)
    expect(server.pollTimes).toEqual([0, 1_000])
  })

  it('polls again straight after a full long-poll window', async () => {
    const server = stubDecision([longPoll(50), answered])
    const result = ask(120_000)
    await vi.advanceTimersByTimeAsync(50_000)
    expect((await result).approved).toBe(true)
    expect(server.pollTimes).toEqual([0, 50_000])
  })
})

describe('approvalUrl', () => {
  const approvalUrl = 'https://pushary.com/decide/d1?grant=g'

  it('reaches ask, create and durable-create results', async () => {
    stubDecision([pending], { ...APPROVED, approvalUrl })
    const input = { question: 'Go?', externalId: 'u', approvalUrl: true }
    expect((await client().decisions.ask(input)).approvalUrl).toBe(approvalUrl)
    expect((await client().decisions.create(input)).approvalUrl).toBe(approvalUrl)
    const durable = await createAdapterKernel('the test helpers').createDurableDecision(
      { apiKey: 'pk_test.secret', baseUrl: 'https://invalid.test' },
      { ...input, node: 'n', idempotencyKey: 'run-1' },
    )
    expect(durable.approvalUrl).toBe(approvalUrl)
  })

  it('is absent when the server sent none', async () => {
    stubDecision([pending], APPROVED)
    expect(await ask(1_000)).not.toHaveProperty('approvalUrl')
  })
})

describe('parseRetryAfterMs', () => {
  const now = Date.parse('2026-12-01T00:00:00Z')
  it.each([
    ['5', 5_000],
    ['0', 0],
    ['Tue, 01 Dec 2026 00:00:30 GMT', 30_000],
    ['Mon, 30 Nov 2026 00:00:00 GMT', 0],
    ['soon', undefined],
    ['', undefined],
    [null, undefined],
  ])('reads %j as %j', (header, expected) => {
    expect(parseRetryAfterMs(header, now)).toBe(expected)
  })
})
