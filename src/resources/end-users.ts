import type { RequestFn, EndUserCallStatus, EndUserErasureResult, EndUserMessageInput, EndUserMessageOptions, EndUserMessageResult } from '../types'

export interface EndUsersResource {
  // Removes the end user's phones, Macs and browser subscriptions, cancels their
  // pending decisions (a waiting agent gets a cancelled, never an approval),
  // deletes their decision and notification history, and refuses connect links
  // already issued to them. Safe to repeat: a second call returns the same shape
  // with zero counts. Requires the Partner plan and a full-access key.
  readonly erase: (externalId: string) => Promise<EndUserErasureResult>
  // Whether an unanswered decision can ring this end user, if their number is
  // confirmed, and its country. Never returns the number. A bound key reads only
  // its own end user.
  readonly callStatus: (externalId: string) => Promise<EndUserCallStatus>
  readonly message: (externalId: string, message: EndUserMessageInput, options?: EndUserMessageOptions) => Promise<EndUserMessageResult>
}

const idempotencyHeaders = (options?: EndUserMessageOptions): { readonly headers?: Readonly<Record<string, string>> } =>
  options?.idempotencyKey === undefined ? {} : { headers: { 'Idempotency-Key': options.idempotencyKey } }

export const createEndUsersResource = (request: RequestFn): EndUsersResource =>
  Object.freeze({
    erase: (externalId: string) =>
      request<EndUserErasureResult>('DELETE', `/end-users/${encodeURIComponent(externalId)}`),
    callStatus: (externalId: string) =>
      request<EndUserCallStatus>('GET', `/end-users/${encodeURIComponent(externalId)}/calls`),
    message: (externalId: string, message: EndUserMessageInput, options?: EndUserMessageOptions) =>
      request<EndUserMessageResult>('POST', `/end-users/${encodeURIComponent(externalId)}/messages`, { title: message.title, body: message.body }, idempotencyHeaders(options)),
  })
