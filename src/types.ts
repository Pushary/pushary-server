export interface PusharyConfig {
  readonly apiKey: string
  readonly baseUrl?: string
  /** HTTP request timeout, including response-body reading. Default 65 seconds. */
  readonly requestTimeoutMs?: number
}

export interface RequestContext {
  readonly timeoutMs?: number
  readonly baseUrl: string
  readonly headers: Readonly<Record<string, string>>
}

export interface ListParams {
  readonly limit?: number
  readonly cursor?: string
}

export interface PaginatedResponse<T> {
  readonly data: readonly T[]
  readonly nextCursor?: string
  readonly hasMore: boolean
}

export interface Subscriber {
  readonly id: string
  readonly siteId: string
  readonly endpoint: string
  readonly status: 'active' | 'unsubscribed' | 'expired' | 'bounced'
  readonly browser?: string
  readonly os?: string
  readonly deviceType?: string
  readonly country?: string
  readonly city?: string
  readonly timezone?: string
  readonly language?: string
  readonly tags?: readonly string[]
  readonly externalId?: string
  readonly createdAt: string
  readonly lastActiveAt?: string
}

export interface SubscriberListParams extends ListParams {
  readonly status?: 'active' | 'unsubscribed' | 'expired' | 'bounced'
  readonly tags?: readonly string[]
  readonly externalId?: string
}

export interface UpdateSubscriber {
  readonly tags?: readonly string[]
  readonly externalId?: string
  readonly customData?: Readonly<Record<string, unknown>>
}

export interface Campaign {
  readonly id: string
  readonly siteId: string
  readonly name: string
  readonly title: string
  readonly body: string
  readonly iconUrl?: string
  readonly imageUrl?: string
  readonly actionUrl?: string
  readonly status: 'draft' | 'scheduled' | 'sending' | 'active' | 'paused' | 'completed' | 'cancelled'
  readonly scheduledAt?: string
  readonly totalTargeted: number
  readonly totalSent: number
  readonly totalDelivered: number
  readonly totalClicked: number
  readonly createdAt: string
}

export interface CreateCampaign {
  readonly name: string
  readonly title: string
  readonly body: string
  readonly iconUrl?: string
  readonly imageUrl?: string
  readonly actionUrl?: string
  readonly scheduledAt?: string
  readonly segmentId?: string
  readonly tags?: readonly string[]
}

export interface UpdateCampaign {
  readonly name?: string
  readonly title?: string
  readonly body?: string
  readonly iconUrl?: string
  readonly imageUrl?: string
  readonly actionUrl?: string
  readonly scheduledAt?: string
  readonly status?: 'draft' | 'paused' | 'cancelled'
}

export interface Template {
  readonly id: string
  readonly siteId: string
  readonly name: string
  readonly title: string
  readonly body: string
  readonly iconUrl?: string
  readonly imageUrl?: string
  readonly actionUrl?: string
  readonly createdAt: string
}

export interface CreateTemplate {
  readonly name: string
  readonly title: string
  readonly body: string
  readonly iconUrl?: string
  readonly imageUrl?: string
  readonly actionUrl?: string
}

export interface UpdateTemplate {
  readonly name?: string
  readonly title?: string
  readonly body?: string
  readonly iconUrl?: string
  readonly imageUrl?: string
  readonly actionUrl?: string
}

export interface SendNotification {
  readonly title: string
  readonly body: string
  readonly iconUrl?: string
  readonly imageUrl?: string
  readonly url?: string
  readonly subscriberIds?: readonly string[]
  readonly externalIds?: readonly string[]
  readonly tags?: readonly string[]
  readonly data?: Readonly<Record<string, unknown>>
  readonly metadata?: Readonly<Record<string, unknown>>
  /** Stable across retries of one logical send. Maximum 200 characters. */
  readonly idempotencyKey?: string
}

export interface SendResult {
  readonly success: boolean
  readonly campaignId?: string
  readonly status?: 'queued'
  readonly queued?: number
  readonly duplicate?: boolean
  /** @deprecated This is the queued recipient count, not a device receipt. */
  readonly sent: number
  readonly limits: {
    readonly remaining: number
    readonly limit: number
  }
}

export interface SubscriberCount {
  readonly total: number
  readonly active: number
  readonly unsubscribed: number
}

export interface CampaignStats {
  readonly totalSent: number
  readonly totalDelivered: number
  readonly totalClicked: number
  readonly totalFailed: number
  readonly deliveryRate: number
  readonly clickRate: number
}

export type FlowTriggerType = 
  | 'notification_click' 
  | 'notification_impression' 
  | 'notification_dismiss' 
  | 'subscription' 
  | 'unsubscription'

export type FlowStepType = 'send_notification' | 'delay' | 'exit'

export type FlowStatus = 'draft' | 'active' | 'paused' | 'archived'

export interface FlowStepConfig {
  readonly notification?: {
    readonly title: string
    readonly body: string
    readonly iconUrl?: string
    readonly imageUrl?: string
    readonly actionUrl?: string
  }
  readonly delay?: {
    readonly value: number
    readonly unit: 'seconds' | 'minutes' | 'hours' | 'days'
  }
}

export interface FlowStep {
  readonly id: string
  readonly flowId: string
  readonly stepOrder: number
  readonly stepType: FlowStepType
  readonly config: FlowStepConfig
  readonly createdAt: string
  readonly updatedAt: string
}

export interface Flow {
  readonly id: string
  readonly siteId: string
  readonly name: string
  readonly description?: string
  readonly triggerType: FlowTriggerType
  readonly triggerCampaignId?: string
  readonly status: FlowStatus
  readonly executionCount: number
  readonly createdBy?: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly steps?: readonly FlowStep[]
}

export interface FlowStepInput {
  readonly stepType: FlowStepType
  readonly config: FlowStepConfig
}

export interface CreateFlow {
  readonly name: string
  readonly description?: string
  readonly triggerType: FlowTriggerType
  readonly triggerCampaignId?: string
  readonly steps?: readonly FlowStepInput[]
}

export interface UpdateFlow {
  readonly name?: string
  readonly description?: string
  readonly triggerType?: FlowTriggerType
  readonly triggerCampaignId?: string
  readonly status?: FlowStatus
  readonly steps?: readonly FlowStepInput[]
}

export interface FlowListParams extends ListParams {
  readonly status?: FlowStatus
}

export type DecisionType = 'confirm' | 'select' | 'input'

export type DecisionStatus = 'pending' | 'answered' | 'expired' | 'cancelled'

/**
 * What `decisions.create()` and `decisions.ask()` can report.
 *
 * `stopped` means the workspace kill switch refused the create: no decision was
 * opened and nobody was asked. `ask()` also reports it when the agent was stopped
 * while it waited, and then the decision it opened was cancelled. It is terminal
 * and never an approval. Reading a decision (`get`, `list`, `answer`) never
 * returns it.
 */
export type CreatedDecisionStatus = DecisionStatus | 'stopped'

// What a decision is about. Recorded on the audit row so a decision can be
// grouped, risk-classified and matched against a permission rule by the same
// machinery the CLI path already uses. `toolName` is the action
// ("refund.create", "database.write"); `toolTarget` is what it acts on. A
// free-text question is still all a caller needs, so both stay optional.
/**
 * Typed arguments of an action. Scalars only: a rule reads these, and a nested
 * object has no comparable value to read.
 */
export type DecisionParameters = Readonly<Record<string, string | number | boolean>>

/**
 * How to render one parameter to the person deciding.
 *
 * Declared here rather than imported, for the same reason AuthorizationVerdict
 * is: this package is MIT and must not depend on Pushary's private core, so the
 * wire values are the contract between them.
 *
 * A currency parameter holds MINOR units — 4800 is EUR 48.00. A float cannot
 * hold money exactly and a pre-formatted string cannot be compared by a rule.
 */
export type PresentedFormat =
  | { readonly kind: 'text' }
  | { readonly kind: 'currency'; readonly currency: string }
  | { readonly kind: 'quantity'; readonly unit?: string }
  | { readonly kind: 'timestamp' }
  | { readonly kind: 'boolean' }

export interface PresentedChange {
  /**
   * A key of `parameters`. The value is read from there and never carried here,
   * so what the person sees and what a rule reads cannot be different numbers.
   */
  readonly parameter: string
  /** What to call it to a person: "Refund amount", not "amount_minor". */
  readonly label: string
  readonly format: PresentedFormat
}

/**
 * The action in business language, for the surfaces a person actually reads.
 *
 * Optional. A caller that sends none keeps the free-text `question` it has
 * always sent; only a caller that claims a presentation is held to it, and an
 * invalid one is refused rather than half-rendered.
 */
export interface ActionPresentation {
  /** The action as a person would name it. "Refund order #4471". */
  readonly label: string
  /** What actually happens. "Returns EUR 48.00 to the customer's card." */
  readonly effect: string
  readonly changes?: readonly PresentedChange[]
  /** Optional. Why this one is worth stopping for. */
  readonly risk?: string
}

export interface DecisionSubject {
  readonly toolName?: string
  readonly toolTarget?: string
  /**
   * Who the action runs on behalf of, e.g. `user:u_44` or `team:billing`. This is
   * the principal, which is not necessarily the person who approves: `externalId`
   * names the recipient of the question, `actor` names whose authority the action
   * claims. Max 120 characters.
   */
  readonly actor?: string
  /** Which deployment the action runs against, e.g. `production`. Max 40 characters. */
  readonly environment?: string
  /**
   * Typed arguments of the action, e.g. `{ amount: 4800, currency: 'EUR' }`.
   * Scalars only, at most 32 keys. Recorded on the audit row so an approval can be
   * read back against what it approved.
   *
   * Rejected as a whole (400) if any value is not a string, a finite number or a
   * boolean, rather than being partly dropped: a rule that reads a missing
   * parameter can only ever decide more permissively than one that reads it.
   */
  readonly parameters?: DecisionParameters
  /**
   * What the person deciding sees, in business language. Its `changes` name
   * parameters rather than carrying values, so display and policy read the same
   * numbers. Refused (400) if it names a parameter you did not send, names one
   * whose name marks it secret, or gives a value a format cannot render.
   */
  readonly presentation?: ActionPresentation
  /**
   * Return a short-lived `approvalUrl` you can deliver yourself, over the email,
   * SMS or in-app inbox you already have for this end-user.
   *
   * Off by default: a capability URL returned on every create is a capability URL
   * in every log, for the majority of decisions that never needed one. The link
   * is bound to this decision, this site and this recipient, and expires.
   */
  readonly approvalUrl?: boolean
}

/** Whether a decision can reach this person, and by whose hands. */
export type DecisionDeliverability = 'push' | 'fallback' | 'unreachable'

export interface DecisionReach {
  readonly externalId: string
  /**
   * `push` — Pushary delivers it. `fallback` — nobody is enrolled, but you know
   * this end-user: open the decision with `approvalUrl: true` and deliver the
   * link yourself. `unreachable` — no end-user was named, so there is nobody to
   * reach and no link to mint.
   */
  readonly deliverability: DecisionDeliverability
  readonly reachable: boolean
  readonly reachableChannels: number
  readonly deviceCount: number
  readonly webEndpoints: number
  readonly hint: string
}

/**
 * What the sandbox's simulated approver does.
 *
 * `approve` is the default. `no_answer` leaves the decision open, which is how
 * you exercise your own fail-closed path without waiting on a real phone.
 *
 * Read only by a key issued on your workspace's sandbox site, where nothing is
 * delivered and nobody is asked. Ignored in production, where the approver is a
 * person.
 */
export type SandboxOutcome = 'approve' | 'deny' | 'no_answer'

/**
 * Whether an unanswered decision may ring the end user. Leave it out to apply the
 * default from your Calls settings. `call: false` never calls. `afterSeconds`
 * (60 to 3,600) rings that long after the decision opens, if it is still waiting.
 * Only a full-access key can ask for a call; a bound or agent key may send only
 * `call: false`, and without `escalate` it never calls.
 */
export interface DecisionEscalate {
  readonly call?: false | { readonly afterSeconds: number }
}

/** Who else may be asked: every workspace member in a role, or one member by user id. */
export type DecisionFallbackTeam =
  | { readonly targetKind: 'role'; readonly targetRole: 'owner' | 'admin' | 'member' }
  | { readonly targetKind: 'member'; readonly targetUserId: string }

/**
 * Also send the question as a push to a fallback person if the end user has not
 * answered after `afterSeconds` (60 to 86,400, less than the answer time). Name one
 * end user who has connected a device on this site, or a team target. Without
 * `afterSeconds` the matching rule's fallback delay applies. Whoever answers first
 * decides. Only a full-access key that is not bound to one end user may send it.
 */
export type DecisionFallback =
  | { readonly externalId: string; readonly team?: never; readonly afterSeconds?: number }
  | { readonly team: DecisionFallbackTeam; readonly externalId?: never; readonly afterSeconds?: number }

export type DecisionFallbackStatus = 'scheduled' | 'sent' | 'fallback_undeliverable'

export type PlannedDecisionFallback = {
  readonly status: DecisionFallbackStatus
  readonly afterSeconds: number
  /** When the fallback person is asked if the decision is still waiting. ISO 8601. */
  readonly sendsAt: string
  /** When the fallback was sent or found undeliverable. ISO 8601. */
  readonly settledAt?: string
} & ({ readonly externalId: string } | { readonly team: DecisionFallbackTeam })

/** Who answered a decision for one end user. */
export type DecisionAnsweredBy =
  | { readonly kind: 'end_user'; readonly externalId: string }
  | { readonly kind: 'fallback'; readonly externalId: string }
  | { readonly kind: 'fallback'; readonly userId: string }

export type PhoneCallStatus = 'planned' | 'waiting_for_calling_hours'

export type PhoneCallNotPlannedReason =
  | 'calls_off'
  | 'partner_trial'
  | 'brand_unverified'
  | 'no_end_user'
  | 'sandbox'
  | 'not_requested'
  | 'no_confirmed_number'
  | 'outside_calling_hours'
  | 'daily_call_limit_reached'
  | 'spend_cap_reached'
  | 'price_unavailable'
  | 'expires_before_call'
  | 'question_not_callable'
  | 'lookup_failed'

export interface PlannedPhoneCall {
  readonly status: PhoneCallStatus
  /** When the call rings if the decision is still waiting. ISO 8601. */
  readonly ringsAt: string
}

export interface PhoneCallNotPlanned {
  readonly reason: PhoneCallNotPlannedReason
}

/** Where an answer came from. `voice_call` is an answer given on a phone call. */
export type DecisionAnswerSource =
  | 'dashboard'
  | 'mobile_app'
  | 'mobile_background'
  | 'decide_page'
  | 'live_page'
  | 'answer_link'
  | 'inbox'
  | 'slack'
  | 'mac_app'
  | 'voice_call'
  | 'sandbox'
  | 'telegram'
  | 'teams'

export interface DecisionMediaReference {
  readonly id: string
  readonly label: string
}

export type AskImageReference = DecisionMediaReference

export type DecisionMediaContentType = 'image/png' | 'image/jpeg' | 'image/webp' | 'video/mp4' | 'video/webm' | 'video/quicktime'

export interface DecisionMediaUploadRequest {
  readonly contentType: DecisionMediaContentType
  readonly bytes: number
}

export interface DecisionMediaUploadTicket {
  readonly id: string
  readonly url: string
  readonly headers: Readonly<Record<string, string>>
  readonly kind: DecisionMediaKind
}

export type DecisionMediaKind = 'image' | 'video'

export interface DecisionMediaLink {
  readonly label: string
  readonly url: string
}

export interface DecisionMedia {
  readonly images?: readonly DecisionMediaLink[]
  readonly video?: DecisionMediaLink
}

export interface CreateDecision extends DecisionSubject {
  readonly question: string
  readonly type?: DecisionType
  readonly options?: readonly string[]
  readonly externalId?: string
  // Approver's email. When set and the partner has connected Slack, the approval is
  // DM'd to that specific person (resolved in the workspace) instead of the shared
  // channel. Also usable as a delivery hint for other channels.
  readonly email?: string
  readonly callbackUrl?: string
  readonly agentName?: string
  readonly context?: string
  readonly placeholder?: string
  readonly expiresInSeconds?: number
  readonly wait?: boolean
  readonly timeoutSeconds?: number
  readonly idempotencyKey?: string
  readonly poweredBy?: boolean
  // Refuse (409) instead of opening a decision the end-user cannot receive: when
  // true and the externalId has no enrolled device or push subscription, create
  // throws with an "unreachable" error rather than returning a decision that will
  // expire unanswered. Leave unset to open the decision anyway (it stays available
  // on the hosted decision page).
  readonly requireReachable?: boolean
  readonly sandboxOutcome?: SandboxOutcome
  readonly escalate?: DecisionEscalate
  readonly fallback?: DecisionFallback
  /** Up to two images from `decisions.uploadMedia`. Partner plan. 2.21.0 or later. */
  readonly images?: readonly DecisionMediaReference[]
  /** One video from `decisions.uploadMedia`. Partner plan. 2.21.0 or later. */
  readonly video?: DecisionMediaReference
}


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
export type PermitRefusal = 'not_authorized' | 'action_mismatch' | 'expired' | 'already_consumed'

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

// Reachability of the end-user at create time: whether the decision can actually
// reach them, and over how many channels. Present only for a decision addressed to
// a specific externalId; lets an approve-gate tell "no human reachable" apart from
// "human declined."
export interface DecisionReachability {
  readonly reachable?: boolean
  readonly reachableChannels?: number
  readonly deviceCount?: number
}

export interface DecisionResult extends DecisionReachability {
  /** On `stopped` this names no stored decision: there is nothing to poll, answer or cancel. */
  readonly decisionId: string
  readonly status: CreatedDecisionStatus
  readonly answered: boolean
  readonly value?: string | null
  readonly type?: DecisionType
  readonly question?: string
  readonly pollUrl?: string
  readonly decisionPageUrl?: string
  readonly approvalUrl?: string
  readonly expiresInSeconds?: number
  readonly idempotent?: boolean
  readonly hint?: string
  /** Present on `stopped`: end the turn. */
  readonly handoffAction?: 'stop'
  /** Present when an unanswered decision will ring the end user. */
  readonly phoneCall?: PlannedPhoneCall
  /** Present when it will not, with the reason. */
  readonly phoneCallNotPlanned?: PhoneCallNotPlanned
  /** Present when a fallback person will be asked if the decision is still waiting. */
  readonly fallback?: PlannedDecisionFallback
  /** Present on a sandbox key when a fallback would have been planned. */
  readonly fallbackNotPlanned?: { readonly reason: 'sandbox' }
}

export interface Decision {
  readonly decisionId: string
  readonly status: DecisionStatus
  readonly answered: boolean
  readonly value: string | null
  readonly type: DecisionType
  readonly question: string
  readonly options: readonly string[] | null
  readonly externalId: string | null
  // The free-text context passed at create time. Echoed here and in the webhook.
  readonly context: string | null
  readonly createdAt: string
  readonly answeredAt: string | null
  readonly expiresAt: string | null
  /** Where the answer came from, once answered. Absent from servers before 2.11.0. */
  readonly answeredVia?: DecisionAnswerSource | null
  /** The end user's words, when a deny was recorded from a condition they set on a call. */
  readonly note?: string | null
  /** The fallback person planned for this decision and where it stands. 2.18.0 or later. */
  readonly fallback?: PlannedDecisionFallback
  /** Who answered, on an answered decision for one end user. Absent when Pushary did not see which person answered. 2.18.0 or later. */
  readonly answeredBy?: DecisionAnsweredBy
  /** Can be present on a `get` with `wait` that returns `cancelled` because the agent was stopped: end the turn. */
  readonly handoffAction?: 'stop'
  readonly hint?: string
  /** Signed links to the attached images and video while the decision is pending or answered and the files have not expired. Bearer links: keep them out of logs. 2.21.0 or later. */
  readonly media?: DecisionMedia
}

export interface ListedDecision {
  readonly decisionId: string | null
  readonly status: DecisionStatus
  readonly answered: boolean
  readonly value: string | null
  readonly type: string | null
  readonly question: string
  readonly externalId: string | null
  readonly context: string | null
  readonly createdAt: string
  readonly answeredAt: string | null
  readonly toolName: string | null
  readonly toolTarget: string | null
  readonly autoResolved: boolean
  readonly decisionOrigin: string | null
}

export interface DecisionListOptions {
  readonly limit?: number
  readonly cursor?: string
  readonly from?: string
  readonly to?: string
  readonly externalId?: string
}

export interface DecisionList {
  readonly decisions: readonly ListedDecision[]
  readonly nextCursor: string | null
}

export interface DecisionAnswerResult {
  readonly decisionId: string
  readonly status: DecisionStatus
  readonly answered: boolean
  readonly value?: string | null
}

export interface CancelDecisionResult {
  readonly decisionId: string
  readonly cancelled: boolean
  readonly status: string
}

export interface WebhookSecret {
  readonly webhookSecret: string
}

// The JSON body Pushary POSTs to your callbackUrl when a decision resolves. Verify
// verifyWebhookSignature(rawBody, header, secret) against the X-Pushary-Signature
// header BEFORE trusting it, then read `answer` (canonical; `value` is an alias)
// keyed by `correlationId`. `context` echoes what you passed at create time, so a
// stateless resume can read your own state off it without a correlationId map.
export interface DecisionCallback {
  readonly correlationId: string
  readonly answer: string
  readonly value: string
  readonly answeredAt: string
  readonly type?: DecisionType
  readonly context?: string
  readonly answeredVia?: DecisionAnswerSource
  readonly note?: string
  /** Who answered a decision for one end user: the end user, or the fallback person. Absent for a decision without an end user, or when Pushary did not see which person answered. */
  readonly answeredBy?: DecisionAnsweredBy
}

export type EnrollmentChannel = 'phone' | 'mac' | (string & {})

export interface EnrollmentEvent {
  readonly event: 'enrollment.disconnected'
  readonly eventId: string
  readonly externalId: string
  readonly channel: EnrollmentChannel
  readonly occurredAt: string
}

export interface EnrollmentConnectedEvent {
  readonly event: 'enrollment.connected'
  readonly eventId: string
  readonly externalId: string
  readonly channel: EnrollmentChannel
  readonly occurredAt: string
}

export type ConnectionEvent = EnrollmentConnectedEvent | EnrollmentEvent

// Returned by enroll(): a single-use, short-lived link to show one of your
// end-users so they can turn on phone approvals in one tap. Cache the resulting
// enrollment (phone <-> externalId), NOT this link — it is single-use and expires.
export interface EnrollResult {
  readonly externalId: string
  readonly token: string
  // Native app deep link (pushary://enroll?token=...) — opens the Pushary app directly.
  readonly deepLink: string
  // Universal/app link (https://pushary.com/e/<token>) — safe to render as a
  // button, QR code, or send over email/SMS/Slack. Opens the app if installed,
  // else a web-push fallback page.
  readonly universalLink: string
  readonly expiresInSeconds: number
  // True when a phone or browser that opens this link waits for
  // confirmEndUserDevice() before it receives any decision.
  readonly confirmDevice?: boolean
}

export interface EnrollOptions {
  // How long the link stays valid, 60 to 86400 seconds. Default 86400.
  readonly expiresInSeconds?: number
  // Hold the device that opens the link until you confirm it, so a forwarded
  // link cannot quietly receive this end-user's decisions.
  readonly confirmDevice?: boolean
  readonly phone?: string
}

export type EndUserDeviceStatus = 'awaiting_confirmation' | 'connected'

export interface EndUserDevice {
  readonly id: string
  readonly channel: 'phone' | 'browser'
  readonly status: EndUserDeviceStatus
  readonly platform: 'ios' | 'android' | null
  readonly deviceName: string | null
  readonly createdAt: string
}

export interface EndUserDeviceList {
  readonly externalId: string
  readonly devices: readonly EndUserDevice[]
}

export interface ConfirmDeviceResult {
  readonly confirmed: true
  readonly alreadyConfirmed: boolean
  readonly externalId: string
  readonly deviceId: string
  readonly channel: 'phone' | 'browser'
}

// Input for decisions.ask() — create a decision and block (durably polling)
// until the human answers or the deadline passes.
export interface AskDecision extends DecisionSubject {
  /** Cancel the local wait; the remote decision remains recoverable. */
  readonly signal?: AbortSignal
  readonly question: string
  readonly type?: DecisionType
  readonly options?: readonly string[]
  readonly externalId?: string
  readonly email?: string
  readonly agentName?: string
  readonly context?: string
  readonly placeholder?: string
  readonly expiresInSeconds?: number
  readonly idempotencyKey?: string
  readonly poweredBy?: boolean
  readonly callbackUrl?: string
  readonly requireReachable?: boolean
  readonly sandboxOutcome?: SandboxOutcome
  readonly presentation?: ActionPresentation
  readonly approvalUrl?: boolean
  readonly escalate?: DecisionEscalate
  readonly fallback?: DecisionFallback
  readonly images?: readonly DecisionMediaReference[]
  readonly video?: DecisionMediaReference
  // Total create-and-poll budget before returning (default 55_000ms,
  // serverless-safe). The decision itself stays answerable for its full TTL, so
  // an {answered:false} return can still be resolved later via get() or a webhook.
  readonly timeoutMs?: number
}

export interface AskResult extends DecisionReachability {
  /** On `stopped` there is nothing to poll, answer or cancel: no decision was opened, or the one opened was cancelled. */
  readonly decisionId: string
  readonly status: CreatedDecisionStatus
  readonly answered: boolean
  readonly value: string | null
  readonly type: DecisionType
  // Fail-closed: true only when answered AND (for confirm) affirmative.
  readonly approved: boolean
  readonly approvalUrl?: string
}

// Per-end-user (bound) key issuance for multi-tenant Partners. Mint one with
// keys.issue({ externalId }) for a single end-user session, hand it to the agent
// acting for that user, and revoke it with keys.revoke(keyPrefix) when done. A
// bound key can only create, read and cancel decisions for that exact end-user.
// It cannot enroll devices or answer a decision.
export interface IssueBoundKey {
  readonly externalId: string
  readonly name?: string
  readonly expiresInSeconds?: number
}

export interface BoundKeyResult {
  // The full key (pk_....secret), shown once. Store it as the session credential;
  // it cannot be retrieved again.
  readonly apiKey: string
  readonly keyPrefix: string
  readonly scope: 'bound'
  readonly boundExternalId: string
  readonly expiresAt: string | null
}

export interface BoundKeySummary {
  readonly keyPrefix: string
  readonly name: string
  readonly boundExternalId: string | null
  readonly isActive: boolean
  readonly lastUsedAt: string | null
  readonly expiresAt: string | null
  readonly createdAt: string
}

export interface RevokeKeyResult {
  readonly keyPrefix: string
  readonly revoked: boolean
}

export interface EndUserErasureCounts {
  readonly phones: number
  readonly macs: number
  readonly browsers: number
  readonly decisions: number
  readonly interactions: number
  readonly deliveries: number
  readonly webhookDeliveries: number
  readonly permits: number
  readonly toolActions: number
  readonly analyticsEvents: number
  readonly boundKeys: number
}

export interface EndUserCallStatus {
  /** True when an unanswered decision can ring this end user: your calls are on, you allow them, and they turned calls on with a confirmed number. */
  readonly callsOn: boolean
  readonly numberConfirmed: boolean
  /** ISO 3166 country of the saved number. The number itself is never returned. */
  readonly country: string | null
}

export interface EndUserMessageInput {
  /** At most 120 characters. */
  readonly title: string
  /** At most 1,000 characters. */
  readonly body: string
}

export interface EndUserMessageOptions {
  /** Sent as the Idempotency-Key header, 1 to 512 characters. A replay with the same key and content returns the stored message and is not counted again. */
  readonly idempotencyKey?: string
}

export interface EndUserMessageResult {
  readonly messageId: string
  readonly externalId: string
  readonly createdAt: string
  /** True when the Idempotency-Key matched a message already accepted: it was not counted again, and it was pushed again only if no device received the first push. */
  readonly idempotent: boolean
  readonly pushedDevices: number
  /** True when the message counted as one decision request on a Partner tier. */
  readonly metered: boolean
}

export interface EndUserErasureResult {
  readonly erased: true
  readonly erasureId: string
  readonly externalId: string
  readonly erasedAt: string
  readonly cancelledDecisions: number
  readonly removed: EndUserErasureCounts
}

export type RequestFn = <T>(
  method: string,
  path: string,
  body?: unknown,
  options?: { readonly signal?: AbortSignal; readonly headers?: Readonly<Record<string, string>> },
) => Promise<T>

export interface DecisionRequestOptions {
  readonly signal?: AbortSignal
}
