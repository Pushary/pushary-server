import { afterEach, expect, it, vi } from 'vitest'
import { createPusharyServer, type PusharyServer } from './client'
import { pathThatStaysPut } from './request-path'

afterEach(() => vi.unstubAllGlobals())

const IDS_THAT_LEAVE_THE_PATH = ['', '.', '..']

const watchedServer = () => {
  const fetch = vi.fn(async (_address: string | URL) => Response.json({}))
  vi.stubGlobal('fetch', fetch)
  return { fetch, server: createPusharyServer({ apiKey: 'pk_test.secret' }) }
}

it.each(IDS_THAT_LEAVE_THE_PATH)('never turns removing the record "%s" into erasing the customer', async id => {
  const { fetch, server: { endUsers } } = watchedServer()
  const calls = [
    endUsers.leads.remove('customer', id),
    endUsers.leads.upsert('customer', id, { name: 'Ada' }),
    endUsers.creatives.withdraw('customer', id),
    endUsers.creatives.get('customer', id),
    endUsers.creatives.request('customer', id, { title: 'Post', body: 'Text' }),
  ]
  for (const call of calls) await expect(call).rejects.toThrow('Nothing was sent.')
  expect(fetch).not.toHaveBeenCalled()
})

it.each(IDS_THAT_LEAVE_THE_PATH)('refuses the customer id "%s" in every customer call', async id => {
  const { fetch, server: { endUsers } } = watchedServer()
  const calls = [
    endUsers.erase(id),
    endUsers.callStatus(id),
    endUsers.message(id, { title: 'Hi', body: 'Hello' }),
    endUsers.leads.list(id),
    endUsers.creatives.list(id),
  ]
  for (const call of calls) await expect(call).rejects.toThrow('Nothing was sent.')
  expect(fetch).not.toHaveBeenCalled()
})

const callsWithTheRecord = (server: PusharyServer, id: string) => [
  server.campaigns.get(id),
  server.campaigns.update(id, {}),
  server.campaigns.delete(id),
  server.campaigns.send(id),
  server.campaigns.pause(id),
  server.campaigns.resume(id),
  server.campaigns.stats(id),
  server.flows.get(id),
  server.flows.update(id, {}),
  server.flows.delete(id),
  server.flows.activate(id),
  server.flows.pause(id),
  server.templates.get(id),
  server.templates.update(id, {}),
  server.templates.delete(id),
  server.subscribers.get(id),
  server.subscribers.update(id, {}),
  server.subscribers.delete(id),
  server.decisions.get(id),
  server.decisions.answer(id, 'yes'),
  server.decisions.cancel(id),
]

it.each(IDS_THAT_LEAVE_THE_PATH)('refuses the record id "%s" in every campaign, flow, template, subscriber and decision call', async id => {
  const { fetch, server } = watchedServer()
  for (const call of callsWithTheRecord(server, id)) await expect(call).rejects.toThrow('Nothing was sent.')
  expect(fetch).not.toHaveBeenCalled()
})

it.each(['../end-users/customer', '..\t/end-users/customer', 'one?two', 'one#two', 'one\ntwo'])('sends the record id %j as one step of the address', async id => {
  const { fetch, server } = watchedServer()
  const calls = callsWithTheRecord(server, id)
  await Promise.all(calls)
  expect(fetch).toHaveBeenCalledTimes(calls.length)
  for (const [address] of fetch.mock.calls) {
    const { pathname, search, hash } = new URL(address)
    const [, , , , resource, record] = pathname.split('/')
    expect(['campaigns', 'flows', 'templates', 'subscribers', 'decisions']).toContain(resource)
    expect(decodeURIComponent(record ?? '')).toBe(id)
    expect([search, hash]).toEqual(['', ''])
  }
})

it('refuses an escaped dot, which a URL reads as a dot', () => {
  for (const step of ['%2e%2e', '%2E.', '.%2e', '%2e']) expect(() => pathThatStaysPut(`/campaigns/${step}`)).toThrow(TypeError)
})

it('keeps ids that only contain dots, slashes or spaces next to other characters', () => {
  for (const id of ['a..b', '...', '.env', 'team/42 a', '../customer', '%2e%2e']) {
    const path = `/end-users/${encodeURIComponent(id)}/leads`
    expect(pathThatStaysPut(path)).toBe(path)
  }
})
