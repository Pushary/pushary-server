import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { DENIED_STOPPED, createAdapterKernel, describeAnswer } from './adapters'
import { createPusharyServer } from './client'
import { isApproved } from './util'
import type {
  AskResult,
  AuthorizationEvaluation,
  CreatedDecisionStatus,
  Decision,
  DecisionAnswerResult,
  DecisionResult,
  DecisionStatus,
  ListedDecision,
} from './types'

const STOPPED = {
  decisionId: 'never-stored',
  question: 'Go?',
  type: 'confirm',
  status: 'stopped',
  answered: false,
  handoffAction: 'stop',
  hint: 'The user stopped this agent.',
}
const CONFIG = { apiKey: 'pk_test.secret', baseUrl: 'https://invalid.test/api/v1/server' }
const REQUIRES_HUMAN = { verdict: 'requires_human', policy: null, reason: 'No rule.', authorizationId: null }

const stubStoppedServer = (): string[] => {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v1/server', '')
    calls.push(`${init.method} ${path}`)
    return Response.json(path === '/authorize' ? REQUIRES_HUMAN : STOPPED)
  })
  return calls
}

const client = () => createPusharyServer(CONFIG)
const kernel = createAdapterKernel('the test helpers')

afterEach(() => { vi.unstubAllGlobals() })

describe('a create the kill switch refused', () => {
  it('reports stopped from create, with the stop handoff', async () => {
    stubStoppedServer()
    const created = await client().decisions.create({ question: 'Go?' })
    expect(created).toMatchObject({ status: 'stopped', answered: false, handoffAction: 'stop' })
  })

  it('ends ask at once, unapproved, without polling the decision that was never opened', async () => {
    const calls = stubStoppedServer()
    const result = await client().decisions.ask({ question: 'Go?', timeoutMs: 30_000 })
    expect(result).toMatchObject({ status: 'stopped', answered: false, value: null, approved: false })
    expect(calls).toEqual(['POST /decisions'])
  })

  it('is never an approval, whatever value comes with it', () => {
    for (const type of ['confirm', 'select', 'input'] as const) {
      expect(isApproved({ status: 'stopped', type, value: 'yes' })).toBe(false)
    }
  })

  it('fails authorize closed, says why, and names no decision', async () => {
    const calls = stubStoppedServer()
    expect(await client().authorize({ toolName: 'refund.create' })).toEqual({
      approved: false,
      resolvedBy: 'human',
      policy: null,
      reason: DENIED_STOPPED,
      decisionId: null,
      authorizationId: null,
    })
    expect(calls).toEqual(['POST /authorize', 'POST /decisions'])
  })

  it('denies at the gate with the stop, not with silence', async () => {
    stubStoppedServer()
    const gate = kernel.createGate(CONFIG)
    expect(await gate({ toolName: 't', callId: 'c', sessionId: 's', question: 'Go?', externalId: 'u' })).toEqual({
      approved: false,
      reason: DENIED_STOPPED,
      stopped: true,
    })
  })

  it('never runs a protected action', async () => {
    const calls = stubStoppedServer()
    const run = vi.fn(async () => 'ran')
    const outcome = await kernel.protect(CONFIG)({ action: 'refund.create', externalId: 'u', callId: 'c', runId: 'r', run })
    expect(outcome).toEqual({ ok: false, reason: DENIED_STOPPED })
    expect(run).not.toHaveBeenCalled()
    expect(calls).toEqual(['POST /authorize', 'POST /decisions'])
  })

  it('reaches a durable create, so a run is not parked on it', async () => {
    stubStoppedServer()
    const created = await kernel.createDurableDecision(CONFIG, { question: 'Go?', externalId: 'u', idempotencyKey: 'run-1' })
    expect(created.status).toBe('stopped')
  })

  it.each(['confirm', 'select', 'input'] as const)('tells the model it was stopped for a %s', (type) => {
    const result: AskResult = { decisionId: 'd', status: 'stopped', answered: false, value: null, type, approved: false }
    expect(describeAnswer(type, result)).toBe(DENIED_STOPPED)
  })
})

describe('an authorization consumed after the agent was stopped', () => {
  const REFUSED = { error: STOPPED.hint, refusal: 'stopped', stopped: true, handoffAction: 'stop' }

  it('comes back as a refusal the caller can branch on, not as a thrown error', async () => {
    vi.stubGlobal('fetch', async () => Response.json(REFUSED, { status: 409 }))
    expect(await client().consumeAuthorization({ authorizationId: 'authz_1', toolName: 'refund.create' })).toEqual({
      consumed: false,
      refusal: 'stopped',
      reason: STOPPED.hint,
    })
  })

  it('still throws on a refusal this version does not know', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ...REFUSED, refusal: 'something_new' }, { status: 409 }))
    await expect(client().consumeAuthorization({ authorizationId: 'authz_1', toolName: 'refund.create' })).rejects.toThrow(STOPPED.hint)
  })
})

describe('a decision that was open when the agent was stopped', () => {
  it('carries the stop handoff on a get that waits', async () => {
    const cancelled = { ...STOPPED, decisionId: 'd1', status: 'cancelled', value: null }
    vi.stubGlobal('fetch', async () => Response.json(cancelled))
    const decision = await client().decisions.get('d1', { wait: 30 })
    expect(decision).toMatchObject({ status: 'cancelled', handoffAction: 'stop', hint: STOPPED.hint })
    expect(isApproved(decision)).toBe(false)
  })
})

describe('an ask that was waiting when the agent was stopped', () => {
  const PENDING = { decisionId: 'd1', status: 'pending', answered: false, type: 'confirm' }
  const CANCELLED = { ...PENDING, status: 'cancelled', value: null }
  const STOPPED_MID_WAIT = { ...CANCELLED, handoffAction: 'stop', hint: STOPPED.hint }

  const stubWaitingServer = (polled: object): string[] => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname.replace('/api/v1/server', '')
      calls.push(`${init.method} ${path}`)
      if (path === '/authorize') return Response.json(REQUIRES_HUMAN)
      return Response.json(init.method === 'POST' ? PENDING : polled)
    })
    return calls
  }

  it('reports stopped, unapproved, and stops polling', async () => {
    const calls = stubWaitingServer(STOPPED_MID_WAIT)
    const result = await client().decisions.ask({ question: 'Go?', timeoutMs: 30_000 })
    expect(result).toMatchObject({ decisionId: 'd1', status: 'stopped', answered: false, value: null, approved: false })
    expect(calls).toEqual(['POST /decisions', 'GET /decisions/d1'])
  })

  it('keeps a plain cancel, and a cancel from a server that sends no handoff, as cancelled', async () => {
    stubWaitingServer(CANCELLED)
    const result = await client().decisions.ask({ question: 'Go?', timeoutMs: 30_000 })
    expect(result).toMatchObject({ status: 'cancelled', approved: false })
  })

  it('denies at the gate with the stop', async () => {
    stubWaitingServer(STOPPED_MID_WAIT)
    const gate = kernel.createGate(CONFIG)
    expect(await gate({ toolName: 't', callId: 'c', sessionId: 's', question: 'Go?', externalId: 'u' })).toEqual({
      approved: false,
      reason: DENIED_STOPPED,
      stopped: true,
    })
  })

  it('never runs a protected action and says why', async () => {
    stubWaitingServer(STOPPED_MID_WAIT)
    const run = vi.fn(async () => 'ran')
    const outcome = await kernel.protect(CONFIG)({ action: 'refund.create', externalId: 'u', callId: 'c', runId: 'r', run })
    expect(outcome).toEqual({ ok: false, reason: DENIED_STOPPED })
    expect(run).not.toHaveBeenCalled()
  })

  it('fails authorize closed with the stop', async () => {
    stubWaitingServer(STOPPED_MID_WAIT)
    expect(await client().authorize({ toolName: 'refund.create' })).toMatchObject({ approved: false, reason: DENIED_STOPPED })
  })
})

describe('a policy evaluation for a stopped site', () => {
  it('passes the stop through to a caller that owns its own approver', async () => {
    const stoppedEvaluation = { ...REQUIRES_HUMAN, stopped: true, handoffAction: 'stop' }
    vi.stubGlobal('fetch', async () => Response.json(stoppedEvaluation))
    expect(await client().evaluateAuthorization({ toolName: 'refund.create' })).toEqual(stoppedEvaluation)
  })

  it('leaves both fields absent when the site is not stopped', async () => {
    vi.stubGlobal('fetch', async () => Response.json(REQUIRES_HUMAN))
    const evaluation = await client().evaluateAuthorization({ toolName: 'refund.create' })
    expect([evaluation.stopped, evaluation.handoffAction]).toEqual([undefined, undefined])
  })
})

describe('where stopped can appear', () => {
  it('is typed on create and ask, and on no read', () => {
    expectTypeOf<CreatedDecisionStatus>().toEqualTypeOf<DecisionStatus | 'stopped'>()
    expectTypeOf<DecisionResult['status']>().toEqualTypeOf<CreatedDecisionStatus>()
    expectTypeOf<AskResult['status']>().toEqualTypeOf<CreatedDecisionStatus>()
    expectTypeOf<Decision['status']>().toEqualTypeOf<DecisionStatus>()
    expectTypeOf<ListedDecision['status']>().toEqualTypeOf<DecisionStatus>()
    expectTypeOf<DecisionAnswerResult['status']>().toEqualTypeOf<DecisionStatus>()
    expectTypeOf<Decision['handoffAction']>().toEqualTypeOf<'stop' | undefined>()
    expectTypeOf<AuthorizationEvaluation['stopped']>().toEqualTypeOf<true | undefined>()
    expectTypeOf<AuthorizationEvaluation['handoffAction']>().toEqualTypeOf<'stop' | undefined>()
    expectTypeOf<'stopped'>().not.toMatchTypeOf<DecisionStatus>()
  })
})
