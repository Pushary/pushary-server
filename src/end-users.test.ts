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
