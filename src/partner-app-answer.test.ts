import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'
import { parseDecisionCallback } from './webhook'

const CONFIG = { apiKey: 'pk_test.secret', baseUrl: 'https://invalid.test/api/v1/server' }
const ANSWERED = { decisionId: 'd-1', status: 'answered', answered: true, value: 'yes' }

interface SentRequest {
  readonly method: string | undefined
  readonly path: string
  readonly body: unknown
}

const stubAnswerServer = (): SentRequest[] => {
  const sent: SentRequest[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({
      method: init.method,
      path: new URL(url).pathname.replace('/api/v1/server', ''),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
    })
    return Response.json(ANSWERED)
  })
  return sent
}

afterEach(() => { vi.unstubAllGlobals() })

describe('decisions.answer from your own app', () => {
  it('sends only the answer when no answeredBy is given', async () => {
    const sent = stubAnswerServer()
    await createPusharyServer(CONFIG).decisions.answer('d-1', 'yes')
    expect(sent).toEqual([{ method: 'POST', path: '/decisions/d-1', body: { answer: 'yes' } }])
  })

  it('sends your own user id as answeredBy', async () => {
    const sent = stubAnswerServer()
    const result = await createPusharyServer(CONFIG).decisions.answer('d-1', 'yes', { answeredBy: 'user_8812' })
    expect(sent).toEqual([{ method: 'POST', path: '/decisions/d-1', body: { answer: 'yes', answeredBy: 'user_8812' } }])
    expect(result.value).toBe('yes')
  })
})

describe('a webhook for an answer from your own app', () => {
  const callback = (extra: Readonly<Record<string, unknown>>) =>
    parseDecisionCallback(JSON.stringify({ correlationId: 'd-1', answer: 'yes', answeredAt: '2026-12-15T10:00:00.000Z', ...extra }))

  it('keeps partner_app and the Partner user who answered', () => {
    const parsed = callback({ answeredVia: 'partner_app', answeredBy: { kind: 'partner_user', partnerUserId: 'user_8812' } })
    expect(parsed?.answeredVia).toBe('partner_app')
    expect(parsed?.answeredBy).toEqual({ kind: 'partner_user', partnerUserId: 'user_8812' })
  })

  it('keeps windows_app, which older versions dropped', () => {
    expect(callback({ answeredVia: 'windows_app' })?.answeredVia).toBe('windows_app')
  })

  it('keeps linux_app', () => {
    expect(callback({ answeredVia: 'linux_app' })?.answeredVia).toBe('linux_app')
  })

  it('drops a partner_user without its id', () => {
    for (const answeredBy of [{ kind: 'partner_user' }, { kind: 'partner_user', partnerUserId: '' }, { kind: 'partner_user', partnerUserId: 7 }]) {
      expect(callback({ answeredBy })?.answeredBy).toBeUndefined()
    }
  })
})
