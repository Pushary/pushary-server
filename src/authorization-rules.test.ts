import { afterEach, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'
import { PusharyApiError } from './error'

afterEach(() => vi.unstubAllGlobals())

const BASE = 'https://pushary.com/api/v1/server'

const storedRule = {
  id: 'rule/1',
  toolPattern: 'refund.create',
  effect: 'allow',
  conditions: [{ parameter: 'amount', operator: 'lt', value: 50 }],
  description: 'Small refunds',
  externalId: null,
  enabled: true,
  createdAt: '2026-12-08T10:00:00.000Z',
  updatedAt: '2026-12-08T10:00:00.000Z',
} as const

const client = () => createPusharyServer({ apiKey: 'pk_test.secret' })

const sentBody = (fetch: ReturnType<typeof vi.fn>): unknown =>
  JSON.parse(String((fetch.mock.calls[0]?.[1] as RequestInit).body))

it('lists rules with a GET and returns the array', async () => {
  const fetch = vi.fn(async () => Response.json({ rules: [storedRule] }))
  vi.stubGlobal('fetch', fetch)
  const rules = await client().authorizationRules.list()
  expect(fetch).toHaveBeenCalledWith(`${BASE}/authorization-rules`, expect.objectContaining({ method: 'GET' }))
  expect(rules).toEqual([storedRule])
})

it('creates a rule with a POST of the rule and returns the stored rule', async () => {
  const fetch = vi.fn(async () => Response.json({ rule: storedRule }, { status: 201 }))
  vi.stubGlobal('fetch', fetch)
  const rule = await client().authorizationRules.create({
    toolPattern: 'refund.create',
    effect: 'allow',
    conditions: [{ parameter: 'amount', operator: 'lt', value: 50 }],
    description: 'Small refunds',
  })
  expect(fetch).toHaveBeenCalledWith(`${BASE}/authorization-rules`, expect.objectContaining({ method: 'POST' }))
  expect(sentBody(fetch)).toEqual({
    toolPattern: 'refund.create',
    effect: 'allow',
    conditions: [{ parameter: 'amount', operator: 'lt', value: 50 }],
    description: 'Small refunds',
  })
  expect(rule).toEqual(storedRule)
})

it('sends the answer time and call of a rule that asks a person', async () => {
  const fetch = vi.fn(async () => Response.json({ rule: storedRule }, { status: 201 }))
  vi.stubGlobal('fetch', fetch)
  await client().authorizationRules.create({
    toolPattern: 'refund.create',
    effect: 'require_approval',
    conditions: [],
    expiresInSeconds: 1_800,
    callAfterSeconds: 300,
  })
  expect(sentBody(fetch)).toEqual({
    toolPattern: 'refund.create',
    effect: 'require_approval',
    conditions: [],
    expiresInSeconds: 1_800,
    callAfterSeconds: 300,
  })
})

it('updates a rule with a PATCH to its escaped id', async () => {
  const fetch = vi.fn(async () => Response.json({ rule: { ...storedRule, enabled: false } }))
  vi.stubGlobal('fetch', fetch)
  const rule = await client().authorizationRules.update('rule/1', { enabled: false })
  expect(fetch).toHaveBeenCalledWith(`${BASE}/authorization-rules/rule%2F1`, expect.objectContaining({ method: 'PATCH' }))
  expect(sentBody(fetch)).toEqual({ enabled: false })
  expect(rule.enabled).toBe(false)
})

it('deletes a rule with a DELETE to its escaped id', async () => {
  const fetch = vi.fn(async () => Response.json({ deleted: true, id: 'rule/1' }))
  vi.stubGlobal('fetch', fetch)
  const result = await client().authorizationRules.delete('rule/1')
  expect(fetch).toHaveBeenCalledWith(`${BASE}/authorization-rules/rule%2F1`, expect.objectContaining({ method: 'DELETE', body: undefined }))
  expect(result).toEqual({ deleted: true, id: 'rule/1' })
})

it('surfaces an invalid rule as a 400 with the problem in the body', async () => {
  const refusal = { error: 'toolPattern must be a bare action name: no wildcard, no argument form', problem: 'pattern_invalid' }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(refusal, { status: 400 })))
  const failure = client().authorizationRules.create({ toolPattern: '*', effect: 'allow', conditions: [] })
  await expect(failure).rejects.toBeInstanceOf(PusharyApiError)
  await expect(failure).rejects.toMatchObject({ status: 400, message: refusal.error, body: refusal })
})

it('surfaces the per-site limit as a 409', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'A site may hold at most 200 authorization rules.' }, { status: 409 })))
  const failure = client().authorizationRules.create({ toolPattern: 'refund.create', effect: 'deny', conditions: [] })
  await expect(failure).rejects.toMatchObject({ status: 409, message: 'A site may hold at most 200 authorization rules.' })
})

it('surfaces a plan without rules as a 403', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Authorization rules require the Partner plan', upgradeUrl: '/dashboard/settings?tab=billing' }, { status: 403 })))
  await expect(client().authorizationRules.list()).rejects.toMatchObject({ status: 403 })
})

it('sends dryRun only when evaluateAuthorization asks for it', async () => {
  const fetch = vi.fn(async () => Response.json({ verdict: 'allow', policy: 'refund.create', reason: 'ok', authorizationId: null, dryRun: true }))
  vi.stubGlobal('fetch', fetch)
  const evaluation = await client().evaluateAuthorization({ toolName: 'refund.create', parameters: { amount: 20 }, dryRun: true })
  expect(sentBody(fetch)).toEqual({ toolName: 'refund.create', parameters: { amount: 20 }, dryRun: true })
  expect(evaluation.dryRun).toBe(true)
  expect(evaluation.authorizationId).toBeNull()
})

it('leaves dryRun off the wire for a normal evaluation', async () => {
  const fetch = vi.fn(async () => Response.json({ verdict: 'allow', policy: 'refund.create', reason: 'ok', authorizationId: 'a1' }))
  vi.stubGlobal('fetch', fetch)
  await client().evaluateAuthorization({ toolName: 'refund.create', dryRun: false })
  expect(sentBody(fetch)).toEqual({ toolName: 'refund.create' })
})

it('lists only one end user\'s rules when asked, with the id escaped in the query', async () => {
  const aliceRule = { ...storedRule, externalId: 'alice & co' }
  const fetch = vi.fn(async () => Response.json({ rules: [aliceRule] }))
  vi.stubGlobal('fetch', fetch)
  const rules = await client().authorizationRules.list({ externalId: 'alice & co' })
  expect(fetch).toHaveBeenCalledWith(`${BASE}/authorization-rules?externalId=alice+%26+co`, expect.objectContaining({ method: 'GET' }))
  expect(rules[0]?.externalId).toBe('alice & co')
})

it('creates a rule for one end user by sending its externalId', async () => {
  const fetch = vi.fn(async () => Response.json({ rule: { ...storedRule, externalId: 'alice' } }, { status: 201 }))
  vi.stubGlobal('fetch', fetch)
  const rule = await client().authorizationRules.create({
    toolPattern: 'refund.create',
    effect: 'deny',
    conditions: [],
    externalId: 'alice',
  })
  expect(sentBody(fetch)).toEqual({ toolPattern: 'refund.create', effect: 'deny', conditions: [], externalId: 'alice' })
  expect(rule.externalId).toBe('alice')
})
