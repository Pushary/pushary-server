import type { DecisionMediaReference, DecisionMediaUploadRequest, DecisionMediaUploadTicket, DecisionRequestOptions, RequestFn } from './types'
import { PusharyApiError } from './error'

export const MEDIA_UPLOAD_FAILED = 'media_upload_failed'
export const MEDIA_UPLOAD_TICKET_INVALID = 'media_upload_ticket_invalid'

export interface MediaUploadTicket {
  readonly id: string
  readonly url: string
  readonly headers: Readonly<Record<string, string>>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isStringRecord = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every(entry => typeof entry === 'string')

export const isMediaUploadTicket = (value: unknown): value is MediaUploadTicket =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.url === 'string' &&
  isStringRecord(value.headers)

const isContentLengthHeader = (name: string): boolean => name.toLowerCase() === 'content-length'

export const headersForFetchPut = (headers: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(Object.entries(headers).filter(([name]) => !isContentLengthHeader(name)))

const MEDIA_KINDS: ReadonlySet<unknown> = new Set(['image', 'video'])

export const isDecisionMediaUploadTicket = (value: unknown): value is DecisionMediaUploadTicket =>
  isMediaUploadTicket(value) && isRecord(value) && MEDIA_KINDS.has(value.kind)

const invalidTicketError = (ticket: unknown): PusharyApiError =>
  new PusharyApiError('Pushary returned an upload reservation without id, url and headers', {
    status: 200,
    code: MEDIA_UPLOAD_TICKET_INVALID,
    body: ticket,
  })

const failedUploadError = (response: Response): PusharyApiError =>
  new PusharyApiError(`Media upload failed with HTTP ${response.status}`, {
    status: response.status,
    statusText: response.statusText,
    code: MEDIA_UPLOAD_FAILED,
  })

export interface LabeledMediaUpload {
  readonly reservationPath: string
  readonly file: Blob
  readonly label: string
  readonly options?: DecisionRequestOptions
}

export const reserveDecisionMediaUpload = async (
  request: RequestFn,
  reservationPath: string,
  media: DecisionMediaUploadRequest,
  options?: DecisionRequestOptions,
): Promise<DecisionMediaUploadTicket> => {
  const ticket = await request<unknown>('POST', reservationPath, { contentType: media.contentType, bytes: media.bytes }, options)
  if (!isDecisionMediaUploadTicket(ticket)) throw invalidTicketError(ticket)
  return ticket
}

export const uploadLabeledMedia = async (
  request: RequestFn,
  { reservationPath, file, label, options }: LabeledMediaUpload,
): Promise<DecisionMediaReference> => {
  const ticket = await request<unknown>('POST', reservationPath, { contentType: file.type, bytes: file.size }, options)
  if (!isMediaUploadTicket(ticket)) throw invalidTicketError(ticket)
  const response = await fetch(ticket.url, {
    method: 'PUT',
    headers: headersForFetchPut(ticket.headers),
    body: file,
    signal: options?.signal,
  })
  if (!response.ok) throw failedUploadError(response)
  return { id: ticket.id, label }
}
