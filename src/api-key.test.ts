import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'

const UNREACHABLE_SERVER = 'http://127.0.0.1:9'

const errorFrom = async (apiKey: string): Promise<string> => {
  try {
    await createPusharyServer({ apiKey, baseUrl: UNREACHABLE_SERVER }).decisions.get('decision')
  } catch (error) {
    return String(error)
  }
  return 'no error'
}

afterEach(() => vi.unstubAllGlobals())

describe('a badly pasted API key', () => {
  it.each([
    ['a line break', 'pk_fake.sk_fa\nke'],
    ['a carriage return', 'pk_fake.sk_fa\r\nke'],
    ['a space', 'pk_fake.sk_fa ke'],
    ['a character no key has', 'pk_fake.sk_fa\u2026ke'],
  ])('is refused without being repeated: %s', async (_name, apiKey) => {
    const message = await errorFrom(apiKey)
    expect(message).toContain('API key')
    expect(message).not.toContain('sk_fa')
    expect(message).not.toContain('pk_fake')
  })

  it.each(['pk_fake.sk_fake\n', '  pk_fake.sk_fake\r\n'])('is used without the blank space around it', async apiKey => {
    const sent: Array<string | null> = []
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      sent.push(new Headers(init.headers).get('authorization'))
      return Response.json({ decision: null })
    })
    await createPusharyServer({ apiKey }).decisions.get('decision').catch(() => undefined)
    expect(sent).toEqual(['Bearer pk_fake.sk_fake'])
  })

  it('counts as missing when it is only blank space', () => {
    expect(() => createPusharyServer({ apiKey: ' \n' })).toThrow('API key is required')
  })
})
