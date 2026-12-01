import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { DENIED_STOPPED, createAdapterKernel, describeAnswer } from './adapters'
import { createPusharyServer } from './client'
import { isApproved } from './util'
import type {
  AskResult,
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

describe('a decision that was open when the agent was stopped', () => {
  it('carries the stop handoff on a get that waits', async () => {
    const cancelled = { ...STOPPED, decisionId: 'd1', status: 'cancelled', value: null }
    vi.stubGlobal('fetch', async () => Response.json(cancelled))
    const decision = await client().decisions.get('d1', { wait: 30 })
    expect(decision).toMatchObject({ status: 'cancelled', handoffAction: 'stop', hint: STOPPED.hint })
    expect(isApproved(decision)).toBe(false)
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
    expectTypeOf<'stopped'>().not.toMatchTypeOf<DecisionStatus>()
  })
})
