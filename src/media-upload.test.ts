import { afterEach, expect, it, vi } from 'vitest'
import { createPusharyServer } from './client'
import { PusharyApiError } from './error'
import { MEDIA_UPLOAD_FAILED, MEDIA_UPLOAD_TICKET_INVALID } from './media-upload'

afterEach(() => vi.unstubAllGlobals())

const R2_URL = 'https://bucket.r2.test/decision-media/site/abc?X-Amz-Signature=sig'
const MP4_BYTES = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0, 0x69, 0x73, 0x6f, 0x6d])
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])

const client = () => createPusharyServer({ apiKey: 'pk_test.secret' })

const ticketFor = (id: string, contentType: string, bytes: number) => ({
  id,
  url: R2_URL,
  headers: { 'content-type': contentType, 'content-length': String(bytes), 'if-none-match': '*' },
  kind: contentType.startsWith('video/') ? 'video' : 'image',
})

it('reserves decision media with the file type and size, then PUTs the exact bytes to the signed URL', async () => {
  const video = new Blob([MP4_BYTES], { type: 'video/mp4' })
  const fetch = vi.fn(async (url: string, _init: RequestInit) =>
    url === R2_URL ? new Response(null, { status: 200 }) : Response.json(ticketFor('media-1', 'video/mp4', video.size)))
  vi.stubGlobal('fetch', fetch)

  const reference = await client().decisions.uploadMedia(video, 'Ad cut, 15 seconds')

  expect(reference).toEqual({ id: 'media-1', label: 'Ad cut, 15 seconds' })
  expect(fetch).toHaveBeenNthCalledWith(1, 'https://pushary.com/api/v1/server/decisions/media', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ contentType: 'video/mp4', bytes: MP4_BYTES.length }),
  }))
  const [putUrl, putInit] = fetch.mock.calls[1] ?? []
  expect(putUrl).toBe(R2_URL)
  expect(putInit?.method).toBe('PUT')
  expect(putInit?.body).toBe(video)
})

it('forwards the signed headers to R2 without content-length and without the Pushary key', async () => {
  const image = new Blob([PNG_BYTES], { type: 'image/png' })
  const fetch = vi.fn(async (url: string, _init: RequestInit) =>
    url === R2_URL ? new Response(null, { status: 200 }) : Response.json(ticketFor('media-2', 'image/png', image.size)))
  vi.stubGlobal('fetch', fetch)

  await client().decisions.uploadMedia(image, 'Ad creative')

  expect(fetch.mock.calls[1]?.[1].headers).toEqual({ 'content-type': 'image/png', 'if-none-match': '*' })
})

it('surfaces a 429 budget refusal as a PusharyApiError with its code and never calls R2', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json(
    { error: 'Daily media upload budget exhausted until 00:00 UTC. Create the decision without media', code: 'media_budget_exhausted' },
    { status: 429 },
  ))
  vi.stubGlobal('fetch', fetch)

  const failure = client().decisions.uploadMedia(new Blob([PNG_BYTES], { type: 'image/png' }), 'Ad creative')

  await expect(failure).rejects.toBeInstanceOf(PusharyApiError)
  await expect(failure).rejects.toMatchObject({ status: 429, code: 'media_budget_exhausted' })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('surfaces a refused R2 PUT as a PusharyApiError with the upload failure code', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    url === R2_URL ? new Response('<Error/>', { status: 412, statusText: 'Precondition Failed' }) : Response.json(ticketFor('media-3', 'image/png', 16))))

  const failure = client().decisions.uploadMedia(new Blob([PNG_BYTES], { type: 'image/png' }), 'Ad creative')

  await expect(failure).rejects.toMatchObject({ status: 412, code: MEDIA_UPLOAD_FAILED })
})

it('refuses a reservation response without an upload URL instead of uploading anywhere', async () => {
  const fetch = vi.fn(async () => Response.json({ id: 'media-4', headers: {} }))
  vi.stubGlobal('fetch', fetch)

  const failure = client().decisions.uploadMedia(new Blob([PNG_BYTES], { type: 'image/png' }), 'Ad creative')

  await expect(failure).rejects.toMatchObject({ code: MEDIA_UPLOAD_TICKET_INVALID })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('uploads an ask screenshot through the ask images reservation route', async () => {
  const image = new Blob([PNG_BYTES], { type: 'image/png' })
  const fetch = vi.fn(async (url: string, _init: RequestInit) =>
    url === R2_URL ? new Response(null, { status: 200 }) : Response.json({ id: 'shot-1', url: R2_URL, headers: { 'content-type': 'image/png', 'content-length': '16' } }))
  vi.stubGlobal('fetch', fetch)

  const reference = await client().askImages.upload(image, 'Checkout preview')

  expect(reference).toEqual({ id: 'shot-1', label: 'Checkout preview' })
  expect(fetch.mock.calls[0]?.[0]).toBe('https://pushary.com/api/v1/server/ask/images')
  expect(fetch.mock.calls[1]?.[1].headers).toEqual({ 'content-type': 'image/png' })
})

it('uploads an ask video or file through the ask attachments reservation route', async () => {
  const pdf = new Blob(['%PDF-1.7 contract body'], { type: 'application/pdf' })
  const fetch = vi.fn(async (url: string, _init: RequestInit) =>
    url === R2_URL ? new Response(null, { status: 200 }) : Response.json({ id: 'file-1', url: R2_URL, headers: { 'content-type': 'application/pdf', 'content-length': '22' }, kind: 'file' }))
  vi.stubGlobal('fetch', fetch)

  const reference = await client().askAttachments.upload(pdf, 'Contract')

  expect(reference).toEqual({ id: 'file-1', label: 'Contract' })
  expect(fetch.mock.calls[0]?.[0]).toBe('https://pushary.com/api/v1/server/ask/attachments')
  expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toEqual({ contentType: 'application/pdf', bytes: 22 })
  expect(fetch.mock.calls[1]?.[1].headers).toEqual({ 'content-type': 'application/pdf' })
})

it('sends images and video on decision create', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ decisionId: 'd1', status: 'pending', answered: false }))
  vi.stubGlobal('fetch', fetch)
  const images = [{ id: 'media-1', label: 'Square creative' }]
  const video = { id: 'media-2', label: '15 second cut' }

  await client().decisions.create({ question: 'Publish this ad?', externalId: 'user-1', images, video })

  const sent: unknown = JSON.parse(String(fetch.mock.calls[0]?.[1].body))
  expect(sent).toMatchObject({ question: 'Publish this ad?', images, video })
})

it('sends images and video on ask', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ decisionId: 'd2', status: 'answered', answered: true, value: 'yes', type: 'confirm' }))
  vi.stubGlobal('fetch', fetch)
  const images = [{ id: 'media-1', label: 'Square creative' }]
  const video = { id: 'media-2', label: '15 second cut' }

  await client().decisions.ask({ question: 'Publish this ad?', externalId: 'user-1', images, video })

  const sent: unknown = JSON.parse(String(fetch.mock.calls[0]?.[1].body))
  expect(sent).toMatchObject({ images, video })
})

it('reserves decision media without uploading, for a caller that PUTs the bytes from another machine', async () => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json(ticketFor('media-2', 'video/webm', 4096)))
  vi.stubGlobal('fetch', fetch)

  const ticket = await client().decisions.reserveMediaUpload({ contentType: 'video/webm', bytes: 4096 })

  expect(ticket).toEqual(ticketFor('media-2', 'video/webm', 4096))
  expect(fetch).toHaveBeenCalledTimes(1)
  const [url, init] = fetch.mock.calls[0]
  expect(url).toBe('https://pushary.com/api/v1/server/decisions/media')
  expect(init.method).toBe('POST')
  expect(JSON.parse(String(init.body))).toEqual({ contentType: 'video/webm', bytes: 4096 })
})

it('refuses a reservation response that is not an upload ticket', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ id: 'media-3', url: R2_URL })))

  const failure = client().decisions.reserveMediaUpload({ contentType: 'image/png', bytes: 512 })

  await expect(failure).rejects.toBeInstanceOf(PusharyApiError)
  await expect(failure).rejects.toMatchObject({ code: MEDIA_UPLOAD_TICKET_INVALID })
})
