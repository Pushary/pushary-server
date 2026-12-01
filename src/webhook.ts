import { createHmac, timingSafeEqual } from 'crypto'
import type { DecisionCallback, EnrollmentEvent } from './types'

// The header carrying the HMAC-SHA256 signature of the raw callback body.
export const SIGNATURE_HEADER = 'x-pushary-signature'

// Verify a Pushary webhook. Pass the RAW request body (not re-serialized JSON),
// the X-Pushary-Signature header, and your webhook secret (decisions.getWebhookSecret()).
// Constant-time comparison; returns false on any mismatch.
export const verifyWebhookSignature = (
  rawBody: string,
  signature: string | null | undefined,
  secret: string,
): boolean => {
  if (!signature || !secret) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

// Parse a verified decision callback body into a typed object. Returns null if the
// body is not a decision callback (missing correlationId/answer). Verify the
// signature FIRST — this does no verification. Read `answer` (canonical) keyed by
// `correlationId`; `context` echoes what you passed at create time.
export const parseDecisionCallback = (rawBody: string): DecisionCallback | null => {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const p = parsed as Record<string, unknown>
  if (typeof p.correlationId !== 'string' || typeof p.answer !== 'string') return null
  return {
    correlationId: p.correlationId,
    answer: p.answer,
    value: typeof p.value === 'string' ? p.value : p.answer,
    answeredAt: typeof p.answeredAt === 'string' ? p.answeredAt : '',
    ...(typeof p.context === 'string' ? { context: p.context } : {}),
  }
}

const ENROLLMENT_DISCONNECTED = 'enrollment.disconnected'

const jsonObjectOf = (rawBody: string): object | null => {
  try {
    const parsed: unknown = JSON.parse(rawBody)
    return typeof parsed === 'object' && parsed !== null ? parsed : null
  } catch {
    return null
  }
}

const textField = (body: object, field: string): string | null => {
  const value: unknown = Reflect.get(body, field)
  return typeof value === 'string' && value !== '' ? value : null
}

export const parseEnrollmentEvent = (rawBody: string): EnrollmentEvent | null => {
  const body = jsonObjectOf(rawBody)
  if (!body || textField(body, 'event') !== ENROLLMENT_DISCONNECTED) return null
  const eventId = textField(body, 'eventId')
  const externalId = textField(body, 'externalId')
  const channel = textField(body, 'channel')
  const occurredAt = textField(body, 'occurredAt')
  if (!eventId || !externalId || !channel || !occurredAt) return null
  return { event: ENROLLMENT_DISCONNECTED, eventId, externalId, channel, occurredAt }
}
