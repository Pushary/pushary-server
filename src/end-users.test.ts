import { afterEach, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'
import { PusharyApiError } from './error'

afterEach(() => vi.unstubAllGlobals())

it('erases one end user with a DELETE to their escaped id and returns the server counts', async () => {
  const erased = {
    erased: true, erasureId: 'erasure-1', externalId: 'team/42 a', erasedAt: '2026-12-03T12:00:00.000Z', cancelledDecisions: 1,
    removed: { phones: 1, macs: 0, browsers: 0, decisions: 2, interactions: 2, deliveries: 1, webhookDeliveries: 0, permits: 0, toolActions: 0, analyticsEvents: 0 },
  }
  const fetch = vi.fn(async () => Response.json(erased))
  vi.stubGlobal('fetch', fetch)
  const result = await createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers.erase('team/42 a')
  expect(fetch).toHaveBeenCalledWith('https://pushary.com/api/v1/server/end-users/team%2F42%20a', expect.objectContaining({ method: 'DELETE', body: undefined }))
  expect(result).toEqual(erased)
})

it('surfaces a refused erasure as a PusharyApiError with its status', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Erasure temporarily unavailable', message: 'Nothing was erased. Retry the same request.' }, { status: 503 })))
  const failure = createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers.erase('customer')
  await expect(failure).rejects.toBeInstanceOf(PusharyApiError)
  await expect(failure).rejects.toMatchObject({ status: 503 })
})

it('reads the call status of one end user with a GET to their escaped id, never a number', async () => {
  const status = { callsOn: true, numberConfirmed: true, country: 'DE' }
  const fetch = vi.fn(async () => Response.json(status))
  vi.stubGlobal('fetch', fetch)
  const result = await createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers.callStatus('team/42 a')
  expect(fetch).toHaveBeenCalledWith('https://pushary.com/api/v1/server/end-users/team%2F42%20a/calls', expect.objectContaining({ method: 'GET' }))
  expect(result).toEqual(status)
})

it('messages one end user with a POST of title and body and sends the idempotency key as a header', async () => {
  const sent = { messageId: 'msg-1', externalId: 'team/42 a', createdAt: '2026-12-08T12:00:00.000Z', idempotent: false, pushedDevices: 1, metered: true }
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json(sent, { status: 201 }))
  vi.stubGlobal('fetch', fetch)
  const result = await createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers.message('team/42 a', { title: 'Refund sent', body: 'It went out today.' }, { idempotencyKey: 'refund-1' })
  expect(fetch).toHaveBeenCalledWith('https://pushary.com/api/v1/server/end-users/team%2F42%20a/messages', expect.objectContaining({ method: 'POST', body: JSON.stringify({ title: 'Refund sent', body: 'It went out today.' }) }))
  const headers = fetch.mock.calls[0]?.[1].headers
  expect(headers).toMatchObject({ 'Idempotency-Key': 'refund-1', Authorization: 'Bearer pk_test.secret' })
  expect(result).toEqual(sent)
})

it('sends no idempotency header when no key is given', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ messageId: 'msg-2' }, { status: 201 }))
  vi.stubGlobal('fetch', fetch)
  await createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers.message('customer', { title: 'Hi', body: 'Hello' })
  expect(fetch.mock.calls[0]?.[1].headers).not.toHaveProperty('Idempotency-Key')
})

it('surfaces a rate limited message as a PusharyApiError with its code and retry delay', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'end_user_message_rate_limited', code: 'end_user_message_rate_limited', message: 'An end user can receive at most 20 messages an hour.' }, { status: 429, headers: { 'Retry-After': '60' } })))
  const failure = createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers.message('customer', { title: 'Hi', body: 'Hello' })
  await expect(failure).rejects.toBeInstanceOf(PusharyApiError)
  await expect(failure).rejects.toMatchObject({ status: 429, code: 'end_user_message_rate_limited', retryAfterMs: 60_000 })
})
