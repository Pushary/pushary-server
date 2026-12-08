import type {
  RequestFn,
  AuthorizationRule,
  CreateAuthorizationRule,
  UpdateAuthorizationRule,
  DeleteAuthorizationRuleResult,
} from '../types'

export interface AuthorizationRulesResource {
  readonly list: () => Promise<readonly AuthorizationRule[]>
  readonly create: (rule: CreateAuthorizationRule) => Promise<AuthorizationRule>
  readonly update: (id: string, patch: UpdateAuthorizationRule) => Promise<AuthorizationRule>
  readonly delete: (id: string) => Promise<DeleteAuthorizationRuleResult>
}

const rulePath = (id: string): string => `/authorization-rules/${encodeURIComponent(id)}`

export const createAuthorizationRulesResource = (request: RequestFn): AuthorizationRulesResource =>
  Object.freeze({
    list: () =>
      request<{ rules: readonly AuthorizationRule[] }>('GET', '/authorization-rules').then((r) => r.rules),
    create: (rule: CreateAuthorizationRule) =>
      request<{ rule: AuthorizationRule }>('POST', '/authorization-rules', rule).then((r) => r.rule),
    update: (id: string, patch: UpdateAuthorizationRule) =>
      request<{ rule: AuthorizationRule }>('PATCH', rulePath(id), patch).then((r) => r.rule),
    delete: (id: string) => request<DeleteAuthorizationRuleResult>('DELETE', rulePath(id)),
  })
