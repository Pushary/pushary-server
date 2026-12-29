import type {
  RequestFn,
  DecisionRequestOptions,
  CreateDecision,
  DecisionResult,
  Decision,
  DecisionList,
  DecisionListOptions,
  DecisionAnswerOptions,
  DecisionAnswerResult,
  CancelDecisionResult,
  WebhookSecret,
  AskDecision,
  AskResult,
  DecisionType,
  CreatedDecisionStatus,
  DecisionMediaReference,
  DecisionMediaUploadRequest,
  DecisionMediaUploadTicket,
} from '../types'
import { randomUUID } from 'crypto'
import { isApproved } from '../util'
import { errorWithDecisionId } from '../error'
import { reserveDecisionMediaUpload, uploadLabeledMedia } from '../media-upload'
import {
  delayUntilAborted,
  failedPollDelayMs,
  isTransientPollFailure,
  pendingPollDelayMs,
} from '../decision-polling'

const answerBodyOf = (answer: string, options: DecisionAnswerOptions | undefined): Readonly<Record<string, string>> =>
  options?.answeredBy === undefined ? { answer } : { answer, answeredBy: options.answeredBy }

// A single long-poll window. The server clamps GET ?wait to 55s, so ask() loops
// windows of this size until the decision resolves or the caller deadline passes.
const POLL_WINDOW_SECONDS = 50
const DEFAULT_ASK_TIMEOUT_MS = 55_000
const DECISION_MEDIA_RESERVATION_PATH = '/decisions/media'

const askStatusOfPolledDecision = (polled: Decision): CreatedDecisionStatus =>
  polled.handoffAction === 'stop' ? 'stopped' : polled.status

// Human-in-the-loop decisions: ask a specific end-user to approve, then resume
// on their answer via webhook or poll. See the Partner integration guide.
export interface DecisionsResource {
  // Create a decision. Defaults to async (returns immediately with a decisionId);
  // pass wait:true to block up to ~55s for a fast answer. Always pass
  // idempotencyKey so a retried call does not ask the same human twice.
  readonly create: (data: CreateDecision, options?: DecisionRequestOptions) => Promise<DecisionResult>
  // Poll for the outcome. opts.wait long-polls up to N seconds. Reads durably, so
  // it still resolves after the live window closes.
  readonly get: (id: string, opts?: DecisionRequestOptions & { readonly wait?: number }) => Promise<Decision>
  readonly list: (opts?: DecisionListOptions) => Promise<DecisionList>
  // Create a decision and block until the human answers or the deadline passes,
  // polling durably (so a crashed/resumed process still gets the answer). Returns
  // a fail-closed `approved` flag. Default deadline 55s (serverless-safe); the
  // decision stays answerable for its full TTL, so an {answered:false} return is
  // resolvable later via get() or a callbackUrl. This is the one call most agents
  // need. Each call reaches the human: without an idempotencyKey a fresh unique
  // key is generated per call, so two asks with the same text never collapse into
  // one silent auto-approval. Pass your own stable idempotencyKey (tied to your
  // operation id) only when you WANT a retried call to dedupe.
  readonly ask: (data: AskDecision) => Promise<AskResult>
  // Relay the end-user's answer from your own authenticated app (delegated auth).
  // Pass answeredBy with your own user id to record who chose it.
  readonly answer: (id: string, answer: string, options?: DecisionAnswerOptions) => Promise<DecisionAnswerResult>
  readonly cancel: (id: string, options?: DecisionRequestOptions) => Promise<CancelDecisionResult>
  // Your webhook signing secret (created on first call). Verify callbacks with
  // verifyWebhookSignature(rawBody, header, secret).
  readonly getWebhookSecret: () => Promise<WebhookSecret>
  readonly rotateWebhookSecret: () => Promise<WebhookSecret>
  readonly uploadMedia: (file: Blob, label: string, options?: DecisionRequestOptions) => Promise<DecisionMediaReference>
  readonly reserveMediaUpload: (media: DecisionMediaUploadRequest, options?: DecisionRequestOptions) => Promise<DecisionMediaUploadTicket>
}

export const createDecisionsResource = (request: RequestFn): DecisionsResource => {
  const ask = async (data: AskDecision): Promise<AskResult> => {
    // Idempotency is caller intent, never inferred from content: two asks with the
    // same text are usually two distinct decisions, so a content hash would make
    // the second silently replay the first answer (auto-approving a second refund,
    // or blocking a re-ask for the server's whole idempotency window). Default to a
    // unique key per call so every ask reaches the human; callers wanting retry
    // dedup pass their own stable key tied to their operation.
    const idempotencyKey = data.idempotencyKey ?? randomUUID()

    const timeoutMs = Math.max(0, data.timeoutMs ?? DEFAULT_ASK_TIMEOUT_MS)
    // Zero retains the create-only API. Positive budgets include creation and polling.
    const deadline = Date.now() + timeoutMs
    const controller = new AbortController()
    const abort = () => controller.abort(data.signal?.reason)
    if (data.signal?.aborted) abort()
    else data.signal?.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(() => controller.abort(new DOMException('Pushary ask timed out', 'TimeoutError')), timeoutMs || 65_000)
    try {
      const created = await request<DecisionResult>('POST', '/decisions', {
        question: data.question,
        type: data.type,
        options: data.options,
        externalId: data.externalId,
        email: data.email,
        agentName: data.agentName,
        context: data.context,
        placeholder: data.placeholder,
        toolName: data.toolName,
        toolTarget: data.toolTarget,
        actor: data.actor,
        environment: data.environment,
        parameters: data.parameters,
        // Its changes name parameters rather than carrying values, so what the
        // person sees is read from the same numbers a rule compares.
        presentation: data.presentation,
        approvalUrl: data.approvalUrl,
        expiresInSeconds: data.expiresInSeconds,
        poweredBy: data.poweredBy,
        callbackUrl: data.callbackUrl,
        requireReachable: data.requireReachable,
        requireDeviceUnlock: data.requireDeviceUnlock,
        // Read only by a key issued on your workspace's sandbox site, where the
        // simulator answers instead of a person. Ignored in production.
        sandboxOutcome: data.sandboxOutcome,
        escalate: data.escalate,
        fallback: data.fallback,
        group: data.group,
        remind: data.remind,
        images: data.images,
        video: data.video,
        idempotencyKey,
        wait: false,
      }, { signal: controller.signal })

      const type: DecisionType = created.type ?? data.type ?? 'confirm'
      let status: CreatedDecisionStatus = created.status
      let answered = created.answered
      let value: string | null = created.value ?? null

      let consecutiveFailures = 0

      while (status === 'pending' && Date.now() < deadline) {
        const pollStartedAt = Date.now()
        let nextPollDelayMs: number
        const waitSeconds = Math.max(
          1,
          Math.min(POLL_WINDOW_SECONDS, Math.ceil((deadline - Date.now()) / 1000)),
        )
        try {
          const polled = await request<Decision>('GET', `/decisions/${created.decisionId}`, {
            wait: waitSeconds,
          }, { signal: controller.signal })
          status = askStatusOfPolledDecision(polled)
          answered = polled.answered
          value = polled.value
          consecutiveFailures = 0
          nextPollDelayMs = pendingPollDelayMs(Date.now() - pollStartedAt)
        } catch (error) {
          if (data.signal?.aborted) throw error
          if (controller.signal.aborted) break
          if (!isTransientPollFailure(error)) throw errorWithDecisionId(error, created.decisionId)
          consecutiveFailures += 1
          nextPollDelayMs = failedPollDelayMs(error, consecutiveFailures)
        }
        if (status === 'pending') {
          await delayUntilAborted(Math.min(nextPollDelayMs, deadline - Date.now()), controller.signal)
          data.signal?.throwIfAborted()
        }
      }

      return {
        decisionId: created.decisionId,
        status,
        answered,
        value,
        type,
        approved: isApproved({ status, type, value }),
        // Surfaced from the create response so a caller can tell an unanswered
        // decision that reached nobody (reachable:false) apart from a real decline.
        reachable: created.reachable,
        reachableChannels: created.reachableChannels,
        deviceCount: created.deviceCount,
        requireDeviceUnlock: created.requireDeviceUnlock,
        deviceUnlockReady: created.deviceUnlockReady,
        ...(created.approvalUrl ? { approvalUrl: created.approvalUrl } : {}),
      }
    } finally {
      clearTimeout(timer)
      data.signal?.removeEventListener('abort', abort)
    }
  }

  return Object.freeze({
    create: (data: CreateDecision, options?: DecisionRequestOptions) => request<DecisionResult>('POST', '/decisions', data, options),
    get: (id: string, opts?: DecisionRequestOptions & { readonly wait?: number }) =>
      request<Decision>('GET', `/decisions/${encodeURIComponent(id)}`, opts?.wait ? { wait: opts.wait } : undefined, opts),
    list: (opts?: DecisionListOptions) =>
      request<DecisionList>('GET', '/decisions', opts ? { ...opts } : undefined),
    ask,
    answer: (id: string, answer: string, options?: DecisionAnswerOptions) =>
      request<DecisionAnswerResult>('POST', `/decisions/${encodeURIComponent(id)}`, answerBodyOf(answer, options)),
    cancel: (id: string, options?: DecisionRequestOptions) => request<CancelDecisionResult>('DELETE', `/decisions/${encodeURIComponent(id)}`, undefined, options),
    getWebhookSecret: () => request<WebhookSecret>('GET', '/webhook-secret'),
    rotateWebhookSecret: () => request<WebhookSecret>('POST', '/webhook-secret'),
    uploadMedia: (file: Blob, label: string, options?: DecisionRequestOptions) =>
      uploadLabeledMedia(request, { reservationPath: DECISION_MEDIA_RESERVATION_PATH, file, label, options }),
    reserveMediaUpload: (media: DecisionMediaUploadRequest, options?: DecisionRequestOptions) =>
      reserveDecisionMediaUpload(request, DECISION_MEDIA_RESERVATION_PATH, media, options),
  })
}
