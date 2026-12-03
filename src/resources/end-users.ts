import type { RequestFn, EndUserErasureResult } from '../types'

export interface EndUsersResource {
  // Removes the end user's phones, Macs and browser subscriptions, cancels their
  // pending decisions (a waiting agent gets a cancelled, never an approval),
  // deletes their decision and notification history, and refuses connect links
  // already issued to them. Safe to repeat: a second call returns the same shape
  // with zero counts. Requires the Partner plan and a full-access key.
  readonly erase: (externalId: string) => Promise<EndUserErasureResult>
}

export const createEndUsersResource = (request: RequestFn): EndUsersResource =>
  Object.freeze({
    erase: (externalId: string) =>
      request<EndUserErasureResult>('DELETE', `/end-users/${encodeURIComponent(externalId)}`),
  })
