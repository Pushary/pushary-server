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

const LEAD = { name: 'Ada', company: 'Lovelace, Inc', email: 'ada@example.com', fields: [{ label: 'Budget', value: '5,000' }], notify: true }
const CREATIVE = { title: 'Launch post', body: 'Two versions', images: [{ id: 'upload-1', label: 'Hero' }], url: 'https://agency.test/post' }

const answering = (body: unknown, status = 200) => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json(body, { status }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const requestsOf = (fetch: ReturnType<typeof answering>) =>
  fetch.mock.calls.map(([url, { method, body }]) => [method, url, typeof body === 'string' ? JSON.parse(body) : undefined])

it('creates or updates a lead with a PUT to your own lead id and passes notify on', async () => {
  const saved = { lead: { leadId: 'crm/8812', externalId: 'team/42 a', name: 'Ada' }, created: true, changed: true, clientCanSee: true, pushedDevices: 1, metered: true }
  const fetch = answering(saved, 201)
  expect(await createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers.leads.upsert('team/42 a', 'crm/8812', LEAD)).toEqual(saved)
  expect(requestsOf(fetch)).toEqual([['PUT', 'https://pushary.com/api/v1/server/end-users/team%2F42%20a/leads/crm%2F8812', LEAD]])
})

it('lists leads page by page and removes one', async () => {
  const page = { leads: [], nextCursor: 'next+page' }
  const fetch = answering(page)
  const { leads } = createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers
  expect(await leads.list('customer')).toEqual(page)
  await leads.list('customer', { cursor: 'next+page' })
  await leads.remove('customer', 'crm-1')
  expect(requestsOf(fetch)).toEqual([
    ['GET', 'https://pushary.com/api/v1/server/end-users/customer/leads', undefined],
    ['GET', 'https://pushary.com/api/v1/server/end-users/customer/leads?cursor=next%2Bpage', undefined],
    ['DELETE', 'https://pushary.com/api/v1/server/end-users/customer/leads/crm-1', undefined],
  ])
})

it('asks for a sign-off with a PUT, reads it back without its envelope, lists and withdraws', async () => {
  const waiting = { creativeId: 'post 1', externalId: 'customer', version: 2, title: 'Launch post', status: 'waiting' }
  const fetch = answering({ creative: waiting, created: false, changed: true, pushedDevices: 1, metered: true })
  const { creatives } = createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers
  expect((await creatives.request('customer', 'post 1', CREATIVE)).creative.version).toBe(2)
  expect(await creatives.get('customer', 'post 1')).toEqual(waiting)
  await creatives.list('customer', { cursor: 'c1' })
  await creatives.withdraw('customer', 'post 1')
  expect(requestsOf(fetch)).toEqual([
    ['PUT', 'https://pushary.com/api/v1/server/end-users/customer/creatives/post%201', CREATIVE],
    ['GET', 'https://pushary.com/api/v1/server/end-users/customer/creatives/post%201', undefined],
    ['GET', 'https://pushary.com/api/v1/server/end-users/customer/creatives?cursor=c1', undefined],
    ['DELETE', 'https://pushary.com/api/v1/server/end-users/customer/creatives/post%201', undefined],
  ])
})

it('surfaces a refused creative with its code, so the caller can tell a switch from a storage problem', async () => {
  answering({ error: 'creatives_switched_off', code: 'creatives_switched_off', message: 'Creatives are switched off.' }, 409)
  const failure = createPusharyServer({ apiKey: 'pk_test.secret' }).endUsers.creatives.request('customer', 'post-1', CREATIVE)
  await expect(failure).rejects.toBeInstanceOf(PusharyApiError)
  await expect(failure).rejects.toMatchObject({ status: 409, code: 'creatives_switched_off' })
})
