import type { DecisionFallbackTeam, DecisionParameters, DecisionSubject } from './types'

// The three answers the authorization boundary can give. Declared here rather
// than imported, because this package is MIT and must not depend on Pushary's
// private core; the wire values are the contract between them.
export type AuthorizationVerdict = 'allow' | 'deny' | 'requires_human'

// Everything POST /authorize reads. Split out from AuthorizeRequest because the
// evaluation is usable on its own: a caller that owns its escalation asks only
// this, and the ask-shaped fields below would be dead weight on that call.
export interface AuthorizationQuery extends DecisionSubject {
  /** The action being authorized. Required: a rule has to name it. */
  readonly toolName: string
  /** Your own id for the end-user this action belongs to. */
  readonly externalId?: string
  /**
   * Shown to the person, if policy defers to one. Defaults to the action and its
   * target, so a caller that only names the action still asks a readable question.
   */
  readonly question?: string
  readonly agentName?: string
}

export interface AuthorizationEvaluationQuery extends AuthorizationQuery {
  /** Evaluate only. Nothing is recorded and authorizationId is null. A bound key gets 403. */
  readonly dryRun?: boolean
}

export interface AuthorizeRequest extends AuthorizationQuery {
  /** Forwarded to the ask, and used only when policy defers to a person. */
  readonly timeoutMs?: number
  readonly expiresInSeconds?: number
  readonly idempotencyKey?: string
  readonly requireReachable?: boolean
}

export interface AuthorizeResult {
  /** Fail-closed. False for a denial, when nobody answered, and when the agent was stopped. */
  readonly approved: boolean
  /** What settled it: a rule, or a person. */
  readonly resolvedBy: 'policy' | 'human'
  /** The rule that decided, or null when no rule named the action. */
  readonly policy: string | null
  readonly reason: string
  /** The decision opened when policy deferred to a person, else null. */
  readonly decisionId: string | null
  /** The audit row a policy-settled authorization produced, else null. */
  readonly authorizationId: string | null
}

// Raw shape of POST /authorize, before the SDK resolves a requires_human verdict
// by asking a person.
export interface AuthorizationEvaluation {
  readonly verdict: AuthorizationVerdict
  readonly policy: string | null
  readonly reason: string
  readonly authorizationId: string | null
  /** Present when the agent was stopped. A caller that sends `requires_human` to its own approver must stop instead when `stopped` is true. */
  readonly stopped?: true
  readonly handoffAction?: 'stop'
  /** True when the request was a dry run. */
  readonly dryRun?: true
}

export type AuthorizationRuleEffect = 'allow' | 'deny' | 'require_approval'

export type AuthorizationConditionOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in'

export type AuthorizationConditionValue = string | number | boolean

export interface AuthorizationCondition {
  readonly parameter: string
  readonly operator: AuthorizationConditionOperator
  /** A list for in and not_in, one value otherwise. A list holds values of one type. Numbers only for gt, gte, lt and lte. */
  readonly value: AuthorizationConditionValue | readonly AuthorizationConditionValue[]
}

/** Only on a require_approval rule. When time runs out, the action is not approved. */
export interface AuthorizationRuleApprovalTiming {
  /** How long the person has to answer, 60 to 86400 seconds. Overrides expiresInSeconds on the request. */
  readonly expiresInSeconds?: number
  /** Phone the person if they have not answered after this many seconds, 60 to 3600. Must be less than expiresInSeconds. */
  readonly callAfterSeconds?: number
  /** Also ask a fallback person after this many seconds, 60 to 86400. Must be less than expiresInSeconds. */
  readonly fallbackAfterSeconds?: number
  /** Who to ask when the end user has not answered. Needs fallbackAfterSeconds. */
  readonly fallbackTeam?: DecisionFallbackTeam
  /** Ask for Face ID, a fingerprint or the passcode in the Pushary app before a yes counts. Not with callAfterSeconds or fallbackTeam. */
  readonly requireDeviceUnlock?: boolean
}

export interface CreateAuthorizationRule extends AuthorizationRuleApprovalTiming {
  /** A bare action name, such as refund.create. No wildcard. */
  readonly toolPattern: string
  readonly effect: AuthorizationRuleEffect
  /** All must match. At most 8. Use [] for a rule on the action alone. */
  readonly conditions: readonly AuthorizationCondition[]
  /** Up to 200 characters. */
  readonly description?: string
  /** Scope the rule to one enrolled end user. Their rules decide an action before workspace rules when one names it. Leave out for a workspace rule. */
  readonly externalId?: string
}

export interface ListAuthorizationRulesOptions {
  /** Only the rules for this end user. */
  readonly externalId?: string
}

export type UpdateAuthorizationRule =
  | (AuthorizationRuleApprovalTiming & {
      readonly toolPattern: string
      readonly effect: AuthorizationRuleEffect
      readonly conditions: readonly AuthorizationCondition[]
      readonly description?: string | null
      readonly enabled?: boolean
    })
  | {
      readonly toolPattern?: never
      readonly effect?: never
      readonly conditions?: never
      readonly expiresInSeconds?: never
      readonly callAfterSeconds?: never
      readonly fallbackAfterSeconds?: never
      readonly fallbackTeam?: never
      readonly requireDeviceUnlock?: never
      readonly description?: string | null
      readonly enabled?: boolean
    }

export interface AuthorizationRule extends AuthorizationRuleApprovalTiming {
  readonly id: string
  readonly toolPattern: string
  readonly effect: AuthorizationRuleEffect
  readonly conditions: readonly AuthorizationCondition[]
  readonly description: string | null
  /** The end user this rule is for, or null for a workspace rule. */
  readonly externalId: string | null
  readonly enabled: boolean
  readonly createdAt: string
  readonly updatedAt: string
}

export interface DeleteAuthorizationRuleResult {
  readonly deleted: true
  readonly id: string
}

// ---------------------------------------------------------------------------
// The permit: one authorization, one execution.
//
// A verdict says an action MAY happen. It does not say it happened once. Between
// the two sit every framework retry, every resumed run and every concurrent
// worker, and a refund authorized once and issued twice is the failure this
// boundary exists to prevent.
// ---------------------------------------------------------------------------

/**
 * The exact subject an authorization was recorded against.
 *
 * Carried from the gate to the consume rather than rebuilt, because the two have
 * to name the same action and rebuilding it is a second chance for them not to.
 * The server digests this and what it recorded, and refuses unless they match.
 */
export interface AuthorizationBinding {
  /** The settled authorization: a policy verdict's id, or an approved decision's id. */
  readonly authorizationId: string
  readonly toolName: string
  readonly toolTarget?: string
  readonly actor?: string
  readonly environment?: string
  readonly externalId?: string
  readonly parameters?: DecisionParameters
}

/**
 * Who allowed it, frozen when it was allowed.
 *
 * A rule can be edited and a member can lose their seat. An authorization that
 * can only say "something allowed this" is not an audit trail, so the deciding
 * authority is copied onto the permit and never updated.
 */
export type AuthorizationAuthority =
  | {
      readonly kind: 'policy'
      readonly rulePattern?: string
      readonly authorizationRuleId?: string
      readonly policyId?: string
    }
  | {
      readonly kind: 'human'
      readonly answeredAt: string
      readonly answerSource?: string
      readonly approverUserId?: string
      readonly approverExternalId?: string
    }

/** Why a consume was refused. Every branch is a refusal; none of them means allowed. */
export type PermitRefusal = 'not_authorized' | 'action_mismatch' | 'expired' | 'already_consumed' | 'stopped'

export type PermitExecutionState = 'running' | 'succeeded' | 'failed'

export interface ConsumedAuthorization {
  readonly permitId: string
  readonly authority: AuthorizationAuthority
  /** ISO-8601. The permit is spent already; this is when it would have stopped being spendable. */
  readonly expiresAt: string
}

export type ConsumeAuthorizationResult =
  | { readonly consumed: true; readonly permit: ConsumedAuthorization }
  | {
      readonly consumed: false
      readonly refusal: PermitRefusal
      readonly reason: string
      /** On `already_consumed`, what the winning execution did. */
      readonly executionState?: PermitExecutionState
    }

export type ExecutionOutcome = 'succeeded' | 'failed'

export interface ExecutionReceipt {
  readonly permitId: string
  readonly outcome: ExecutionOutcome
  /** Bounded and redacted server-side. What the action did, or why it did not. */
  readonly summary?: string
}
