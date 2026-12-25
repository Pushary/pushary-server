import type {
  RequestFn,
  EndUserCallStatus,
  EndUserCreative,
  EndUserCreativeInput,
  EndUserCreativeList,
  EndUserCreativeResult,
  EndUserCreativeWithdrawal,
  EndUserErasureResult,
  EndUserLeadInput,
  EndUserLeadList,
  EndUserLeadRemoval,
  EndUserLeadResult,
  EndUserMessageInput,
  EndUserMessageOptions,
  EndUserMessageResult,
  EndUserRecordListOptions,
} from '../types'

export interface EndUserLeadsResource {
  readonly upsert: (externalId: string, leadId: string, lead: EndUserLeadInput) => Promise<EndUserLeadResult>
  readonly list: (externalId: string, options?: EndUserRecordListOptions) => Promise<EndUserLeadList>
  readonly remove: (externalId: string, leadId: string) => Promise<EndUserLeadRemoval>
}

export interface EndUserCreativesResource {
  readonly request: (externalId: string, creativeId: string, creative: EndUserCreativeInput) => Promise<EndUserCreativeResult>
  readonly get: (externalId: string, creativeId: string) => Promise<EndUserCreative>
  readonly list: (externalId: string, options?: EndUserRecordListOptions) => Promise<EndUserCreativeList>
  readonly withdraw: (externalId: string, creativeId: string) => Promise<EndUserCreativeWithdrawal>
}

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
  readonly leads: EndUserLeadsResource
  readonly creatives: EndUserCreativesResource
}

const idempotencyHeaders = (options?: EndUserMessageOptions): { readonly headers?: Readonly<Record<string, string>> } =>
  options?.idempotencyKey === undefined ? {} : { headers: { 'Idempotency-Key': options.idempotencyKey } }

const endUserPath = (externalId: string): string => `/end-users/${encodeURIComponent(externalId)}`

const leadsPath = (externalId: string): string => `${endUserPath(externalId)}/leads`

const leadPath = (externalId: string, leadId: string): string => `${leadsPath(externalId)}/${encodeURIComponent(leadId)}`

const creativesPath = (externalId: string): string => `${endUserPath(externalId)}/creatives`

const creativePath = (externalId: string, creativeId: string): string => `${creativesPath(externalId)}/${encodeURIComponent(creativeId)}`

const pageQueryOf = (options: EndUserRecordListOptions | undefined): EndUserRecordListOptions | undefined =>
  options?.cursor === undefined ? undefined : { cursor: options.cursor }

const createLeadsResource = (request: RequestFn): EndUserLeadsResource =>
  Object.freeze({
    upsert: (externalId: string, leadId: string, lead: EndUserLeadInput) =>
      request<EndUserLeadResult>('PUT', leadPath(externalId, leadId), lead),
    list: (externalId: string, options?: EndUserRecordListOptions) =>
      request<EndUserLeadList>('GET', leadsPath(externalId), pageQueryOf(options)),
    remove: (externalId: string, leadId: string) =>
      request<EndUserLeadRemoval>('DELETE', leadPath(externalId, leadId)),
  })

const createCreativesResource = (request: RequestFn): EndUserCreativesResource =>
  Object.freeze({
    request: (externalId: string, creativeId: string, creative: EndUserCreativeInput) =>
      request<EndUserCreativeResult>('PUT', creativePath(externalId, creativeId), creative),
    get: (externalId: string, creativeId: string) =>
      request<{ creative: EndUserCreative }>('GET', creativePath(externalId, creativeId)).then(({ creative }) => creative),
    list: (externalId: string, options?: EndUserRecordListOptions) =>
      request<EndUserCreativeList>('GET', creativesPath(externalId), pageQueryOf(options)),
    withdraw: (externalId: string, creativeId: string) =>
      request<EndUserCreativeWithdrawal>('DELETE', creativePath(externalId, creativeId)),
  })

export const createEndUsersResource = (request: RequestFn): EndUsersResource =>
  Object.freeze({
    erase: (externalId: string) =>
      request<EndUserErasureResult>('DELETE', endUserPath(externalId)),
    callStatus: (externalId: string) =>
      request<EndUserCallStatus>('GET', `${endUserPath(externalId)}/calls`),
    message: (externalId: string, message: EndUserMessageInput, options?: EndUserMessageOptions) =>
      request<EndUserMessageResult>('POST', `${endUserPath(externalId)}/messages`, { title: message.title, body: message.body }, idempotencyHeaders(options)),
    leads: createLeadsResource(request),
    creatives: createCreativesResource(request),
  })
