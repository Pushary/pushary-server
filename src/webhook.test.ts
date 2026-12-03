import { createHmac } from 'crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'
import { verifyWebhookSignature } from './webhook'

const SECRET = 'whsec_test'
const BODY = JSON.stringify({ correlationId: 'decision-1', answer: 'yes', value: 'yes', answeredAt: '2026-12-03T10:00:00Z' })
const SIGNED_AT = 1_796_300_000

const hmac = (content: string, secret = SECRET): string => createHmac('sha256', secret).update(content).digest('hex')
const timestamped = (at: number, body = BODY, secret = SECRET): string => `t=${at},v1=${hmac(`${at}.${body}`, secret)}`

afterEach(() => vi.unstubAllGlobals())

it('keeps verifying the body-only X-Pushary-Signature exactly as before', () => {
  expect(verifyWebhookSignature(BODY, hmac(BODY), SECRET)).toBe(true)
  expect(verifyWebhookSignature(`${BODY} `, hmac(BODY), SECRET)).toBe(false)
  expect(verifyWebhookSignature(BODY, hmac(BODY, 'other'), SECRET)).toBe(false)
  expect(verifyWebhookSignature(BODY, null, SECRET)).toBe(false)
  expect(verifyWebhookSignature(BODY, hmac(BODY), '')).toBe(false)
})

it('accepts a Pushary-Signature signed within five minutes either way', () => {
  for (const drift of [0, 300, -300]) {
    expect(verifyWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT + drift })).toBe(true)
  }
})

it('refuses a Pushary-Signature with a stale or future timestamp, so a captured callback cannot be replayed', () => {
  expect(verifyWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT + 301 })).toBe(false)
  expect(verifyWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT - 301 })).toBe(false)
  expect(verifyWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT + 3_000, toleranceSeconds: 3_600 })).toBe(true)
})

it('refuses a Pushary-Signature whose timestamp or body was changed, or that is malformed', () => {
  const now = { nowSeconds: SIGNED_AT }
  const moved = timestamped(SIGNED_AT).replace(`t=${SIGNED_AT}`, `t=${SIGNED_AT + 1}`)
  expect(verifyWebhookSignature(BODY, moved, SECRET, now)).toBe(false)
  expect(verifyWebhookSignature(BODY.replace('yes', 'no'), timestamped(SIGNED_AT), SECRET, now)).toBe(false)
  expect(verifyWebhookSignature(BODY, timestamped(SIGNED_AT, BODY, 'other'), SECRET, now)).toBe(false)
  for (const malformed of ['t=', `t=${SIGNED_AT}`, `t=${SIGNED_AT},v1=`, `t=abc,v1=${hmac(BODY)}`, `t=-5,v1=${hmac(BODY)}`]) {
    expect(verifyWebhookSignature(BODY, malformed, SECRET, now)).toBe(false)
  }
})

it('accepts any one matching v1 signature in the header', () => {
  const header = `t=${SIGNED_AT},v1=${hmac('unrelated')},v1=${hmac(`${SIGNED_AT}.${BODY}`)}`
  expect(verifyWebhookSignature(BODY, header, SECRET, { nowSeconds: SIGNED_AT })).toBe(true)
})

it('sends the same enroll body as before when no options are given, and the options when they are', async () => {
  const fetch = vi.fn(async () => Response.json({}))
  vi.stubGlobal('fetch', fetch)
  const client = createPusharyServer({ apiKey: 'pk_test.secret' })
  await client.enroll('customer-1')
  await client.enroll('customer-1', { expiresInSeconds: 600, confirmDevice: true })
  await client.endUserDevices('customer/1')
  await client.confirmEndUserDevice('customer/1', 'device-1')
  expect(fetch).toHaveBeenNthCalledWith(1, 'https://pushary.com/api/v1/server/enroll', expect.objectContaining({ method: 'POST', body: JSON.stringify({ externalId: 'customer-1' }) }))
  expect(fetch).toHaveBeenNthCalledWith(2, 'https://pushary.com/api/v1/server/enroll', expect.objectContaining({ method: 'POST', body: JSON.stringify({ externalId: 'customer-1', expiresInSeconds: 600, confirmDevice: true }) }))
  expect(fetch).toHaveBeenNthCalledWith(3, 'https://pushary.com/api/v1/server/end-users/customer%2F1/devices', expect.objectContaining({ method: 'GET' }))
  expect(fetch).toHaveBeenNthCalledWith(4, 'https://pushary.com/api/v1/server/end-users/customer%2F1/devices/device-1/confirm', expect.objectContaining({ method: 'POST', body: undefined }))
})
