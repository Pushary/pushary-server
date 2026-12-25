import { afterEach, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'
import { pathThatStaysPut } from './request-path'

afterEach(() => vi.unstubAllGlobals())

const IDS_THAT_LEAVE_THE_PATH = ['', '.', '..']

const watchedServer = () => {
  const fetch = vi.fn(async () => Response.json({}))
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

it('refuses the same ids where a resource does not escape them', async () => {
  const { fetch, server } = watchedServer()
  await expect(server.decisions.cancel('..')).rejects.toThrow('Nothing was sent.')
  await expect(server.campaigns.delete('../end-users/customer')).rejects.toThrow('Nothing was sent.')
  expect(fetch).not.toHaveBeenCalled()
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
