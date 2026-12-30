import { createHmac, timingSafeEqual } from 'crypto'
import type {
  ConnectionEvent, CreativeAnsweredEvent, DecisionAnsweredBy, DecisionAnswerSource, DecisionCallback, DecisionClosedOutcome, DecisionExpiredEvent, DecisionLifecycleEvent, DecisionType,
  EndUserCreativeAnswer, EnrollmentEvent,
} from './types'

// The header carrying the HMAC-SHA256 signature of the raw callback body. It
// carries no timestamp, so a captured callback can be replayed: prefer
// TIMESTAMPED_SIGNATURE_HEADER.
export const SIGNATURE_HEADER = 'x-pushary-signature'

// The header carrying `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`.
// Sent on every callback alongside SIGNATURE_HEADER.
export const TIMESTAMPED_SIGNATURE_HEADER = 'pushary-signature'

export const DEFAULT_SIGNATURE_TOLERANCE_SECONDS = 300

export interface VerifyWebhookOptions {
  // How far the signed timestamp may sit from now, either way. Default 300.
  readonly toleranceSeconds?: number
  // The current time in unix seconds, for tests. Default: the system clock.
  readonly nowSeconds?: number
}

const hmacHex = (secret: string, content: string): string =>
  createHmac('sha256', secret).update(content).digest('hex')

const sameSignature = (expected: string, received: string): boolean => {
  const a = Buffer.from(expected)
  const b = Buffer.from(received)
  return a.length === b.length && timingSafeEqual(a, b)
}

interface TimestampedSignature {
  readonly timestamp: number
  readonly signatures: readonly string[]
}

const TIMESTAMP_PATTERN = /^\d{1,12}$/

const parseTimestampedSignature = (header: string): TimestampedSignature | null => {
  const parts = header.split(',').map((part) => part.trim())
  const values = (key: string): string[] =>
    parts.filter((part) => part.startsWith(`${key}=`)).map((part) => part.slice(key.length + 1))
  const [timestamp] = values('t')
  const signatures = values('v1').filter((signature) => signature.length > 0)
  if (timestamp === undefined || !TIMESTAMP_PATTERN.test(timestamp) || signatures.length === 0) return null
  return { timestamp: Number(timestamp), signatures }
}

const isTimestampedSignature = (signature: string): boolean => signature.trimStart().startsWith('t=')

const isUsableTolerance = (toleranceSeconds: number): boolean =>
  Number.isFinite(toleranceSeconds) && toleranceSeconds >= 0

const hasOneTimestampAndOnlyKeyedParts = (header: string): boolean => {
  const parts = header.split(',').map((part) => part.trim())
  return parts.every((part) => part.includes('=')) && parts.filter((part) => part.startsWith('t=')).length === 1
}

const verifyTimestamped = (rawBody: string, header: string, secret: string, options: VerifyWebhookOptions): boolean => {
  const parsed = parseTimestampedSignature(header)
  if (!parsed) return false
  const tolerance = options.toleranceSeconds ?? DEFAULT_SIGNATURE_TOLERANCE_SECONDS
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)
  if (Math.abs(now - parsed.timestamp) > tolerance) return false
  const expected = hmacHex(secret, `${parsed.timestamp}.${rawBody}`)
  return parsed.signatures.some((signature) => sameSignature(expected, signature))
}

// Verify a Pushary webhook. Pass the RAW request body (not re-serialized JSON),
// a signature header, and your webhook secret (decisions.getWebhookSecret()).
// A value starting with `t=` is checked against its timestamp, within 300
// seconds by default; any other value is checked as the body-only
// X-Pushary-Signature. Because the mode follows the value, this alone gives no
// replay protection: use verifyTimestampedWebhookSignature. Constant-time
// comparison; returns false on any mismatch.
export const verifyWebhookSignature = (
  rawBody: string,
  signature: string | null | undefined,
  secret: string,
  options: VerifyWebhookOptions = {},
): boolean => {
  if (!signature || !secret) return false
  return isTimestampedSignature(signature)
    ? verifyTimestamped(rawBody, signature, secret, options)
    : sameSignature(hmacHex(secret, rawBody), signature)
}

// Verify the Pushary-Signature header and nothing else. Unlike
// verifyWebhookSignature, a value that is not `t=<unix seconds>,v1=<hex>` is
// refused, so a captured X-Pushary-Signature value moved into this header
// cannot be replayed. Use this for new integrations.
export const verifyTimestampedWebhookSignature = (
  rawBody: string,
  signature: string | null | undefined,
  secret: string,
  options: VerifyWebhookOptions = {},
): boolean => {
  if (!signature || !secret || !isTimestampedSignature(signature)) return false
  if (!isUsableTolerance(options.toleranceSeconds ?? DEFAULT_SIGNATURE_TOLERANCE_SECONDS)) return false
  if (!hasOneTimestampAndOnlyKeyedParts(signature)) return false
  return verifyTimestamped(rawBody, signature, secret, options)
}

// Parse a verified decision callback body into a typed object. Returns null if the
// body is not a decision callback (missing correlationId/answer). Verify the
// signature FIRST — this does no verification. Read `answer` (canonical) keyed by
// `correlationId`; `context` echoes what you passed at create time.
const DECISION_ANSWER_SOURCES: readonly DecisionAnswerSource[] = [
  'dashboard', 'mobile_app', 'mobile_background', 'decide_page', 'live_page', 'answer_link', 'inbox', 'slack', 'mac_app', 'voice_call', 'sandbox', 'telegram', 'teams', 'windows_app', 'linux_app', 'partner_app', 'partner_widget', 'recommended_answer',
]

const DECISION_TYPES: readonly DecisionType[] = ['confirm', 'select', 'input']

const isDecisionType = (value: unknown): value is DecisionType =>
  typeof value === 'string' && (DECISION_TYPES as readonly string[]).includes(value)

const isDecisionAnswerSource = (value: unknown): value is DecisionAnswerSource =>
  typeof value === 'string' && (DECISION_ANSWER_SOURCES as readonly string[]).includes(value)

const answeredByEndUser = (body: object): DecisionAnsweredBy | null => {
  const externalId = textField(body, 'externalId')
  return externalId === null ? null : { kind: 'end_user', externalId }
}

const answeredByFallback = (body: object): DecisionAnsweredBy | null => {
  const externalId = textField(body, 'externalId')
  if (externalId !== null) return { kind: 'fallback', externalId }
  const userId = textField(body, 'userId')
  return userId === null ? null : { kind: 'fallback', userId }
}

const answeredByPartnerUser = (body: object): DecisionAnsweredBy | null => {
  const partnerUserId = textField(body, 'partnerUserId')
  return partnerUserId === null ? null : { kind: 'partner_user', partnerUserId }
}

const decisionAnsweredByOf = (value: unknown): DecisionAnsweredBy | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const kind: unknown = Reflect.get(value, 'kind')
  if (kind === 'partner_user') return answeredByPartnerUser(value)
  if (kind === 'end_user') return answeredByEndUser(value)
  if (kind === 'fallback') return answeredByFallback(value)
  return null
}

const answeredByFieldOf = (value: unknown): { readonly answeredBy?: DecisionAnsweredBy } => {
  const answeredBy = decisionAnsweredByOf(value)
  return answeredBy === null ? {} : { answeredBy }
}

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
    ...(isDecisionType(p.type) ? { type: p.type } : {}),
    ...(typeof p.context === 'string' ? { context: p.context } : {}),
    ...(isDecisionAnswerSource(p.answeredVia) ? { answeredVia: p.answeredVia } : {}),
    ...(typeof p.note === 'string' ? { note: p.note } : {}),
    ...answeredByFieldOf(p.answeredBy),
  }
}

const ENROLLMENT_DISCONNECTED = 'enrollment.disconnected'
const ENROLLMENT_CONNECTED = 'enrollment.connected'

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

interface ConnectionEventFields {
  readonly eventId: string
  readonly externalId: string
  readonly channel: string
  readonly occurredAt: string
}

const connectionEventFieldsOf = (body: object): ConnectionEventFields | null => {
  const eventId = textField(body, 'eventId')
  const externalId = textField(body, 'externalId')
  const channel = textField(body, 'channel')
  const occurredAt = textField(body, 'occurredAt')
  if (!eventId || !externalId || !channel || !occurredAt) return null
  return { eventId, externalId, channel, occurredAt }
}

export const parseEnrollmentEvent = (rawBody: string): EnrollmentEvent | null => {
  const body = jsonObjectOf(rawBody)
  if (!body || textField(body, 'event') !== ENROLLMENT_DISCONNECTED) return null
  const fields = connectionEventFieldsOf(body)
  return fields ? { event: ENROLLMENT_DISCONNECTED, ...fields } : null
}

export const parseConnectionEvent = (rawBody: string): ConnectionEvent | null => {
  const body = jsonObjectOf(rawBody)
  if (!body || textField(body, 'event') !== ENROLLMENT_CONNECTED) return parseEnrollmentEvent(rawBody)
  const fields = connectionEventFieldsOf(body)
  return fields ? { event: ENROLLMENT_CONNECTED, ...fields } : null
}

const CREATIVE_ANSWERED = 'creative.answered'
const CREATIVE_ANSWERS: readonly EndUserCreativeAnswer[] = ['approved', 'changes_requested']

const creativeAnswerOf = (body: object): EndUserCreativeAnswer | null => {
  const answer = textField(body, 'answer')
  return CREATIVE_ANSWERS.find(known => known === answer) ?? null
}

const creativeVersionOf = (body: object): number | null => {
  const version: unknown = Reflect.get(body, 'version')
  return typeof version === 'number' && Number.isInteger(version) && version > 0 ? version : null
}

export const parseCreativeAnsweredEvent = (rawBody: string): CreativeAnsweredEvent | null => {
  const body = jsonObjectOf(rawBody)
  if (!body || textField(body, 'event') !== CREATIVE_ANSWERED) return null
  const eventId = textField(body, 'eventId')
  const externalId = textField(body, 'externalId')
  const creativeId = textField(body, 'creativeId')
  const occurredAt = textField(body, 'occurredAt')
  const version = creativeVersionOf(body)
  const answer = creativeAnswerOf(body)
  if (!eventId || !externalId || !creativeId || !occurredAt || version === null || answer === null) return null
  return { event: CREATIVE_ANSWERED, eventId, externalId, creativeId, version, answer, note: textField(body, 'note'), occurredAt }
}

const DECISION_EXPIRED = 'decision.expired'

export const parseDecisionExpiredEvent = (rawBody: string): DecisionExpiredEvent | null => {
  const body = jsonObjectOf(rawBody)
  if (!body || textField(body, 'event') !== DECISION_EXPIRED) return null
  const eventId = textField(body, 'eventId')
  const decisionId = textField(body, 'decisionId')
  const externalId = textField(body, 'externalId')
  const occurredAt = textField(body, 'occurredAt')
  if (!eventId || !decisionId || !externalId || !occurredAt) return null
  return { event: DECISION_EXPIRED, eventId, decisionId, externalId, occurredAt }
}

const DECISION_REQUESTED = 'decision.requested'

const DECISION_CLOSED = 'decision.closed'

const CLOSED_OUTCOMES: readonly DecisionClosedOutcome[] = ['answered', 'cancelled', 'expired']

const closedOutcomeOf = (outcome: string | null): DecisionClosedOutcome | undefined =>
  CLOSED_OUTCOMES.find(known => known === outcome)

export const parseDecisionLifecycleEvent = (rawBody: string): DecisionLifecycleEvent | null => {
  const body = jsonObjectOf(rawBody)
  if (!body) return null
  const event = textField(body, 'event')
  const eventId = textField(body, 'eventId')
  const decisionId = textField(body, 'decisionId')
  const externalId = textField(body, 'externalId')
  const occurredAt = textField(body, 'occurredAt')
  if (!eventId || !decisionId || !externalId || !occurredAt) return null
  if (event === DECISION_REQUESTED) {
    const expiresAt = textField(body, 'expiresAt')
    const staysOpen = Reflect.get(body, 'expiresAt') === null
    return expiresAt === null && !staysOpen ? null : { event, eventId, decisionId, externalId, occurredAt, expiresAt }
  }
  const outcome = closedOutcomeOf(textField(body, 'outcome'))
  return event === DECISION_CLOSED && outcome ? { event, eventId, decisionId, externalId, occurredAt, outcome } : null
}
