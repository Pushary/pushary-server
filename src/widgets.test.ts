import { afterEach, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'

afterEach(() => vi.unstubAllGlobals())

it('creates a widget session for one customer', async () => {
  const session = { token: 'claims.signature', siteId: 'site-1', externalId: 'customer-42', expiresAt: '2026-12-30T12:10:00.000Z' }
  const fetch = vi.fn(async () => Response.json(session, { status: 201 }))
  vi.stubGlobal('fetch', fetch)
  const result = await createPusharyServer({ apiKey: 'pk_test.secret' }).widgets.createSession({ externalId: 'customer-42' })
  expect(fetch).toHaveBeenCalledWith('https://pushary.com/api/v1/server/widget-sessions', expect.objectContaining({ method: 'POST', body: JSON.stringify({ externalId: 'customer-42' }) }))
  expect(result).toEqual(session)
})
