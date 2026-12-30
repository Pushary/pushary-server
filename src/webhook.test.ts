import { createHmac } from 'crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'
import { parseConnectionEvent, parseCreativeAnsweredEvent, parseDecisionCallback, parseDecisionExpiredEvent, parseDecisionLifecycleEvent, verifyTimestampedWebhookSignature, verifyWebhookSignature } from './webhook'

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

it('refuses a captured X-Pushary-Signature value replayed in the Pushary-Signature header when verified strictly', () => {
  const captured = hmac(BODY)
  expect(verifyWebhookSignature(BODY, captured, SECRET, { nowSeconds: SIGNED_AT + 86_400 })).toBe(true)
  expect(verifyTimestampedWebhookSignature(BODY, captured, SECRET, { nowSeconds: SIGNED_AT + 86_400 })).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, `  ${captured}`, SECRET, { nowSeconds: SIGNED_AT })).toBe(false)
})

it('accepts a fresh Pushary-Signature when verified strictly, and refuses a stale, future, tampered or missing one', () => {
  for (const drift of [0, 300, -300]) {
    expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT + drift })).toBe(true)
  }
  expect(verifyTimestampedWebhookSignature(BODY, `  ${timestamped(SIGNED_AT)}`, SECRET, { nowSeconds: SIGNED_AT })).toBe(true)
  expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT + 301 })).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT - 301 })).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT + 3_000, toleranceSeconds: 3_600 })).toBe(true)
  expect(verifyTimestampedWebhookSignature(BODY.replace('yes', 'no'), timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT })).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT, BODY, 'other'), SECRET, { nowSeconds: SIGNED_AT })).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, null, SECRET)).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT), '', { nowSeconds: SIGNED_AT })).toBe(false)
  for (const malformed of ['t=', `t=${SIGNED_AT}`, `t=${SIGNED_AT},v1=`, `t=abc,v1=${hmac(BODY)}`, `v1=${hmac(`${SIGNED_AT}.${BODY}`)}`]) {
    expect(verifyTimestampedWebhookSignature(BODY, malformed, SECRET, { nowSeconds: SIGNED_AT })).toBe(false)
  }
})

it('refuses every signature when the strict tolerance is not a finite, non-negative number', () => {
  for (const toleranceSeconds of [Number.NaN, -1, Number.POSITIVE_INFINITY]) {
    expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT + 86_400, toleranceSeconds })).toBe(false)
    expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT, toleranceSeconds })).toBe(false)
  }
  expect(verifyTimestampedWebhookSignature(BODY, timestamped(SIGNED_AT), SECRET, { nowSeconds: SIGNED_AT, toleranceSeconds: 0 })).toBe(true)
})

it('refuses a strict signature with a repeated timestamp or a part without a value', () => {
  const now = { nowSeconds: SIGNED_AT }
  const good = timestamped(SIGNED_AT)
  expect(verifyTimestampedWebhookSignature(BODY, `${good},t=${SIGNED_AT - 86_400}`, SECRET, now)).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, `t=${SIGNED_AT - 86_400},${good}`, SECRET, now)).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, `${good},garbage`, SECRET, now)).toBe(false)
  expect(verifyTimestampedWebhookSignature(BODY, `${good},v0=ignored`, SECRET, now)).toBe(true)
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

const ANSWERED = { event: 'creative.answered', eventId: 'event-1', externalId: 'customer', creativeId: 'post-1', version: 2, answer: 'changes_requested', note: 'Bigger logo', occurredAt: '2026-12-24T10:00:00.000Z' }

it('reads a creative answer and nothing else', () => {
  expect(parseCreativeAnsweredEvent(JSON.stringify({ ...ANSWERED, addedLater: true }))).toEqual(ANSWERED)
  expect(parseCreativeAnsweredEvent(JSON.stringify({ ...ANSWERED, answer: 'approved', note: null }))).toEqual({ ...ANSWERED, answer: 'approved', note: null })
  expect(parseConnectionEvent(JSON.stringify(ANSWERED))).toBeNull()
  expect(parseCreativeAnsweredEvent(JSON.stringify({ ...ANSWERED, event: 'enrollment.connected' }))).toBeNull()
})

it('never reads an unknown or broken answer as an approval', () => {
  for (const broken of [{ answer: 'yes' }, { answer: undefined }, { version: '2' }, { version: 0 }, { externalId: '' }, { creativeId: undefined }, { eventId: 7 }, { occurredAt: null }]) {
    expect(parseCreativeAnsweredEvent(JSON.stringify({ ...ANSWERED, ...broken }))).toBeNull()
  }
  for (const body of ['', 'null', '[]', '"creative.answered"', '{']) expect(parseCreativeAnsweredEvent(body)).toBeNull()
})

const EXPIRED = { event: 'decision.expired', eventId: 'evt_expired_d-1', decisionId: 'd-1', externalId: 'user-1', occurredAt: '2026-12-25T20:00:00.000Z' }

it('reads an expired question, and no other reader takes it for an answer', () => {
  expect(parseDecisionExpiredEvent(JSON.stringify(EXPIRED))).toEqual(EXPIRED)
  expect(parseDecisionCallback(JSON.stringify(EXPIRED))).toBeNull()
  expect(parseConnectionEvent(JSON.stringify(EXPIRED))).toBeNull()
  expect(parseDecisionExpiredEvent(BODY)).toBeNull()
  for (const field of ['event', 'eventId', 'decisionId', 'externalId', 'occurredAt']) {
    expect(parseDecisionExpiredEvent(JSON.stringify({ ...EXPIRED, [field]: undefined }))).toBeNull()
  }
})

const REQUESTED = { event: 'decision.requested', eventId: 'evt_requested_d-1', decisionId: 'd-1', externalId: 'user-1', occurredAt: '2026-12-30T12:00:00.000Z', expiresAt: '2026-12-30T13:00:00.000Z' }
const CLOSED = { event: 'decision.closed', eventId: 'evt_closed_d-1', decisionId: 'd-1', externalId: 'user-1', occurredAt: '2026-12-30T12:05:00.000Z', outcome: 'answered' }

it('reads a question that opened or closed, and no other reader takes either for an answer', () => {
  for (const event of [REQUESTED, { ...REQUESTED, expiresAt: null }, CLOSED, { ...CLOSED, outcome: 'cancelled' }, { ...CLOSED, outcome: 'expired' }]) {
    const body = JSON.stringify(event)
    expect(parseDecisionLifecycleEvent(JSON.stringify({ ...event, addedLater: true }))).toEqual(event)
    expect(parseDecisionCallback(body)).toBeNull()
    expect(parseDecisionExpiredEvent(body)).toBeNull()
    expect(parseConnectionEvent(body)).toBeNull()
  }
})

it('refuses a lifecycle event that is broken or not one', () => {
  for (const field of Object.keys(REQUESTED)) expect(parseDecisionLifecycleEvent(JSON.stringify({ ...REQUESTED, [field]: undefined }))).toBeNull()
  for (const field of Object.keys(CLOSED)) expect(parseDecisionLifecycleEvent(JSON.stringify({ ...CLOSED, [field]: undefined }))).toBeNull()
  for (const outcome of ['yes', 'approved', 'resolved', '', null]) expect(parseDecisionLifecycleEvent(JSON.stringify({ ...CLOSED, outcome }))).toBeNull()
  for (const body of ['', 'null', '[]', '{', JSON.stringify(EXPIRED)]) expect(parseDecisionLifecycleEvent(body)).toBeNull()
})
