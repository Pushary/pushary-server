import type {
  RequestFn,
  AuthorizationRule,
  CreateAuthorizationRule,
  ListAuthorizationRulesOptions,
  UpdateAuthorizationRule,
  DeleteAuthorizationRuleResult,
} from '../types'

export interface AuthorizationRulesResource {
  readonly list: (options?: ListAuthorizationRulesOptions) => Promise<readonly AuthorizationRule[]>
  readonly create: (rule: CreateAuthorizationRule) => Promise<AuthorizationRule>
  readonly update: (id: string, patch: UpdateAuthorizationRule) => Promise<AuthorizationRule>
  readonly delete: (id: string) => Promise<DeleteAuthorizationRuleResult>
}

const listQueryOf = (options: ListAuthorizationRulesOptions | undefined): { readonly externalId: string } | undefined =>
  options?.externalId === undefined ? undefined : { externalId: options.externalId }

const rulePath = (id: string): string => `/authorization-rules/${encodeURIComponent(id)}`

export const createAuthorizationRulesResource = (request: RequestFn): AuthorizationRulesResource =>
  Object.freeze({
    list: (options?: ListAuthorizationRulesOptions) =>
      request<{ rules: readonly AuthorizationRule[] }>('GET', '/authorization-rules', listQueryOf(options)).then((r) => r.rules),
    create: (rule: CreateAuthorizationRule) =>
      request<{ rule: AuthorizationRule }>('POST', '/authorization-rules', rule).then((r) => r.rule),
    update: (id: string, patch: UpdateAuthorizationRule) =>
      request<{ rule: AuthorizationRule }>('PATCH', rulePath(id), patch).then((r) => r.rule),
    delete: (id: string) => request<DeleteAuthorizationRuleResult>('DELETE', rulePath(id)),
  })
