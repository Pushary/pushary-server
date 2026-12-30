export type * from './authorization-types'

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
  /** @deprecated The API refuses tags on a campaign. Use segmentId. */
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

/** Who a decision is for: your own team (`operator`) or one of your customers (`end_user`). 2.25.0 or later. */
export type DecisionAudience = 'operator' | 'end_user'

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

/**
 * Send the end user the same push once more after `afterSeconds` (at least 60,
 * less than the answer time) if the decision is still waiting. Needs `externalId`.
 * An answered, cancelled or expired decision is never reminded, and no answer
 * still counts as no. 2.26.0 or later.
 */
export interface DecisionRemind {
  readonly afterSeconds: number
}

/** Present when the end user will be reminded if the decision is still waiting. 2.26.0 or later. */
export interface PlannedDecisionReminder {
  readonly sendsAt: string
  readonly afterSeconds: number
}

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
  | { readonly kind: 'partner_user'; readonly partnerUserId: string }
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

/** Where an answer came from. `voice_call` is an answer given on a phone call. `partner_app` is an answer your server sent with `decisions.answer()` (2.23.0 or later). `partner_widget` is an answer your customer gave in the approvals widget on your page (2.31.0 or later). */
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
  | 'windows_app'
  | 'linux_app'
  | 'partner_app'
  | 'partner_widget'
  | 'recommended_answer'

export interface DecisionMediaReference {
  readonly id: string
  readonly label: string
}

export type AskImageReference = DecisionMediaReference

export type AskAttachmentReference = DecisionMediaReference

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

export interface DecisionGroup {
  readonly id: string
  readonly summary: string
}

export interface CreateDecision extends DecisionSubject {
  readonly question: string
  readonly type?: DecisionType
  readonly options?: readonly string[]
  readonly externalId?: string
  /** Who the decision is for. Sorts it into the dashboard's views. Left out, it reads back as `operator` without an `externalId` and `end_user` with one. Any other value is refused with `invalid_audience`. 2.25.0 or later. */
  readonly audience?: DecisionAudience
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
  /**
   * Ask for Face ID, a fingerprint or the passcode in the Pushary app before a yes counts. Confirm
   * questions to an end user only. A no works from anywhere. Pushary trusts its own app's report
   * that the check passed. Not with a phone call, a group or a team fallback.
   */
  readonly requireDeviceUnlock?: boolean
  readonly sandboxOutcome?: SandboxOutcome
  readonly escalate?: DecisionEscalate
  readonly fallback?: DecisionFallback
  readonly group?: DecisionGroup
  readonly remind?: DecisionRemind
  /** Up to two images from `decisions.uploadMedia`. Partner plan. 2.21.0 or later. */
  readonly images?: readonly DecisionMediaReference[]
  /** One video from `decisions.uploadMedia`. Partner plan. 2.21.0 or later. */
  readonly video?: DecisionMediaReference
}

// Reachability of the end-user at create time: whether the decision can actually
// reach them, and over how many channels. Present only for a decision addressed to
// a specific externalId; lets an approve-gate tell "no human reachable" apart from
// "human declined."
export interface DecisionReachability {
  readonly reachable?: boolean
  readonly reachableChannels?: number
  readonly deviceCount?: number
  /** True when a yes needs Face ID, a fingerprint or the passcode in the Pushary app. Absent otherwise. */
  readonly requireDeviceUnlock?: boolean
  /** With requireDeviceUnlock: whether this end user has opened a Pushary phone app that can do the check, 1.0.99 or later. */
  readonly deviceUnlockReady?: boolean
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
  /** When the question was answered. On a create that waited and on an idempotent replay. */
  readonly answeredAt?: string | null
  /** Where the answer came from. On a create that waited and on an idempotent replay. */
  readonly answeredVia?: DecisionAnswerSource | null
  /** The person's own words with the answer. They never turn a no into a yes. */
  readonly note?: string | null
  /** Present on `stopped`, and on `cancelled` when the agent was stopped before the answer counted: end the turn. */
  readonly handoffAction?: 'stop'
  /** Present when an unanswered decision will ring the end user. */
  readonly phoneCall?: PlannedPhoneCall
  /** Present when it will not, with the reason. */
  readonly phoneCallNotPlanned?: PhoneCallNotPlanned
  /** Present when a fallback person will be asked if the decision is still waiting. */
  readonly fallback?: PlannedDecisionFallback
  /** Present on a sandbox key when a fallback would have been planned. */
  readonly fallbackNotPlanned?: { readonly reason: 'sandbox' }
  /** The planned reminder. It is sent only if the first push to a phone was queued before `sendsAt` and the decision is still waiting. */
  readonly reminder?: PlannedDecisionReminder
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
  /** Who answered, on an answered decision for one end user. Absent when Pushary did not see which person answered. 2.18.0 or later. `partner_user` (2.23.0 or later) repeats the `answeredBy` your server passed to `decisions.answer()`: your claim, recorded and not checked. */
  readonly answeredBy?: DecisionAnsweredBy
  /** Can be present on a `get` with `wait` that returns `cancelled` because the agent was stopped: end the turn. */
  readonly handoffAction?: 'stop'
  readonly hint?: string
  /** Signed links to the attached images and video while the decision is pending or answered and the files have not expired. Bearer links: keep them out of logs. 2.21.0 or later. */
  readonly media?: DecisionMedia
  /** Who the decision is for, as sent at create, or derived from `externalId` when it was not. Absent from servers before 2.25.0, and in the rare case the server holds only its short-lived cache of the decision. */
  readonly audience?: DecisionAudience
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
  /** Who the decision is for. Absent from servers before 2.25.0. */
  readonly audience?: DecisionAudience
  /** Signed links to the attached images and video, as on `get`. Bearer links: keep them out of logs. 2.33.0 or later. */
  readonly media?: DecisionMedia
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

export interface DecisionAnswerOptions {
  /** Your own id for the signed-in user who chose the answer in your app. 1 to 64 characters, no slash, no control characters, no leading or trailing spaces. Send an id, not an email address. 2.23.0 or later. */
  readonly answeredBy?: string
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

/** A question to one of your end users ran out of time with no answer. Never an approval. */
export interface DecisionExpiredEvent {
  readonly event: 'decision.expired'
  /** The same on every retry. Record it and ignore repeats. */
  readonly eventId: string
  readonly decisionId: string
  readonly externalId: string
  /** When the question's time ran out. ISO 8601. */
  readonly occurredAt: string
}

/** A question to one of your end users started waiting. Read it with `decisions.get(decisionId)`. */
export interface DecisionRequestedEvent {
  readonly event: 'decision.requested'
  /** The same on every retry. Record it and ignore repeats. */
  readonly eventId: string
  readonly decisionId: string
  readonly externalId: string
  /** When the question was created. ISO 8601. */
  readonly occurredAt: string
  /** When the question runs out of time. Null when it stays open until it is answered or cancelled. */
  readonly expiresAt: string | null
}

export type DecisionClosedOutcome = 'answered' | 'cancelled' | 'expired'

/** A question to one of your end users stopped waiting. Never an approval: `answered` can be a yes or a no. */
export interface DecisionClosedEvent {
  readonly event: 'decision.closed'
  /** The same on every retry. Record it and ignore repeats. */
  readonly eventId: string
  readonly decisionId: string
  readonly externalId: string
  /** When the question closed. ISO 8601. */
  readonly occurredAt: string
  readonly outcome: DecisionClosedOutcome
}

export type DecisionLifecycleEvent = DecisionRequestedEvent | DecisionClosedEvent

export interface CreativeAnsweredEvent {
  readonly event: 'creative.answered'
  readonly eventId: string
  readonly externalId: string
  readonly creativeId: string
  readonly version: number
  readonly answer: EndUserCreativeAnswer
  readonly note: string | null
  readonly occurredAt: string
}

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
  // Shown beside your company name in the phone app, for a person who approves for
  // more than one business, such as "Café Milano". Give each business its own end
  // user id: a second link for the same id on the same phone only renames the
  // connection. One line, up to 60 characters;
  // the API refuses anything else with a 400 and the code `invalid_label`.
  readonly label?: string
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
  /**
   * Ask for Face ID, a fingerprint or the passcode in the Pushary app before a yes counts. Confirm
   * questions to an end user only. A no works from anywhere. Pushary trusts its own app's report
   * that the check passed. Not with a phone call, a group or a team fallback.
   */
  readonly requireDeviceUnlock?: boolean
  readonly sandboxOutcome?: SandboxOutcome
  readonly presentation?: ActionPresentation
  readonly approvalUrl?: boolean
  readonly escalate?: DecisionEscalate
  readonly fallback?: DecisionFallback
  readonly group?: DecisionGroup
  readonly remind?: DecisionRemind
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

export interface CreateWidgetSession {
  readonly externalId: string
}

export interface WidgetSession {
  readonly token: string
  readonly siteId: string
  readonly externalId: string
  readonly expiresAt: string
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
  readonly messages?: number
  readonly leads?: number
  readonly creatives?: number
  readonly clientFiles?: number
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

export interface EndUserRecordListOptions {
  readonly cursor?: string
}

export interface EndUserLeadField {
  readonly label: string
  readonly value: string
}

export interface EndUserLeadInput {
  readonly name: string
  readonly company?: string | null
  readonly status?: string | null
  readonly summary?: string | null
  readonly email?: string | null
  readonly phone?: string | null
  readonly url?: string | null
  readonly fields?: readonly EndUserLeadField[]
  readonly notify?: boolean
}

export interface EndUserLead {
  readonly leadId: string
  readonly externalId: string
  readonly name: string
  readonly company: string | null
  readonly status: string | null
  readonly summary: string | null
  readonly email: string | null
  readonly phone: string | null
  readonly url: string | null
  readonly fields: readonly EndUserLeadField[]
  readonly createdAt: string
  readonly updatedAt: string
}

export interface EndUserLeadResult {
  readonly lead: EndUserLead
  readonly created: boolean
  readonly changed: boolean
  readonly clientCanSee: boolean
  readonly pushedDevices: number
  readonly metered: boolean
}

export interface EndUserLeadList {
  readonly leads: readonly EndUserLead[]
  readonly nextCursor: string | null
}

export interface EndUserLeadRemoval {
  readonly leadId: string
  readonly externalId: string
  readonly deleted: boolean
}

export interface EndUserCreativeInput {
  readonly title: string
  readonly body?: string | null
  readonly images?: readonly DecisionMediaReference[]
  readonly video?: DecisionMediaReference | null
  readonly url?: string | null
}

export type EndUserCreativeAnswer = 'approved' | 'changes_requested'

export type EndUserCreativeStatus = 'waiting' | EndUserCreativeAnswer

export interface EndUserCreativeFile extends DecisionMediaReference {
  readonly url: string
}

export interface EndUserCreative {
  readonly creativeId: string
  readonly externalId: string
  readonly version: number
  readonly title: string
  readonly body: string | null
  readonly images: readonly EndUserCreativeFile[]
  readonly video: EndUserCreativeFile | null
  readonly url: string | null
  readonly status: EndUserCreativeStatus
  readonly note: string | null
  readonly createdAt: string
  readonly answeredAt: string | null
}

export interface EndUserCreativeResult {
  readonly creative: EndUserCreative
  readonly created: boolean
  readonly changed: boolean
  readonly pushedDevices: number
  readonly metered: boolean
}

export interface EndUserCreativeList {
  readonly creatives: readonly EndUserCreative[]
  readonly nextCursor: string | null
}

export interface EndUserCreativeWithdrawal {
  readonly creativeId: string
  readonly externalId: string
  readonly withdrawn: boolean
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
