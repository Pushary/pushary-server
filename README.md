# @pushary/server

Let your users approve what your AI agent does, from their phone. They get a push titled with your product name, tap Approve or Deny, and your TypeScript code gets the answer.

Works with any Node.js agent. Ready-made adapters exist for the [Vercel AI SDK](https://github.com/Pushary/pushary-ai-sdk), [LangGraph](https://github.com/Pushary/pushary-langgraph), [Mastra](https://github.com/Pushary/pushary-mastra), the [OpenAI Agents SDK](https://github.com/Pushary/pushary-openai-agents) and the [Claude Agent SDK](https://github.com/Pushary/pushary-claude-agent-sdk).

<p align="center">
  <img src="https://pushary.com/press/readme/builder-approval-light.png" alt="An AI finance agent asks its user on their phone to approve sending $300 to a vendor, with Approve, Deny and Deny with note" width="720" />
</p>

[Try an approval in your browser, no account needed](https://pushary.com/try?utm_source=github&utm_medium=readme&utm_campaign=readme_aeo_dec3&utm_content=pushary-server) · [Embed docs](https://pushary.com/docs/agents/embed?utm_source=github&utm_medium=readme&utm_campaign=readme_aeo_dec3&utm_content=pushary-server)

## Questions this answers

- **How do I add a human approval step to my AI agent?** Connect each user's phone once with `enroll()`, then call `decisions.ask()` when the agent needs a yes. Your code gets the answer.
- **Do my users need a Pushary account?** No. They install the free Pushary app and open your link once. They never sign up or pay.
- **What happens if the user doesn't answer?** A denial, an expired question or no answer at all gives `approved: false`.
- **Can Pushary call my user if they miss the push?** Yes, with a full-access key, once you turn on calls and they opt in. Pushary phones them, reads the approval and records their spoken yes or no. See [Ring the end user when nobody answers](#ring-the-end-user-when-nobody-answers).
- **Can I see who approved what?** Yes. Pushary keeps the decision record and an [audit log](https://pushary.com/docs/agents/audit-log?utm_source=github&utm_medium=readme&utm_campaign=readme_aeo_dec3&utm_content=pushary-server).
- **Can I try it before signing up?** Yes. The [browser demo](https://pushary.com/try?utm_source=github&utm_medium=readme&utm_campaign=readme_aeo_dec3&utm_content=pushary-server) needs no account. Asking your own users needs a Pushary Partner plan, from $99 a month.

Human-in-the-loop (HITL) for AI agents. Your agent asks, and a person approves or answers on their phone by push notification.

This is the server SDK for [Pushary](https://pushary.com). It also sends push notifications.

## What you need

- A Pushary Partner plan, from $99 a month, to ask your own users. [Start the trial](https://pushary.com/sign-up?from=agent&plan=partner&utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=partner-start).
- An API key from [Partner onboarding](https://pushary.com/onboarding/partner?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=partner-start), set as `PUSHARY_API_KEY`.
- Your users install the free Pushary app ([iPhone](https://apps.apple.com/us/app/pushary/id6785677563), [Android](https://play.google.com/store/apps/details?id=com.pushary.app)). They never sign up or pay.
- No phone at hand? Test with a [sandbox key](https://pushary.com/docs/agents/embed-testing?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=guide#api-sandbox) in place of the live one. Any plan or trial can make one. A simulator answers right away, with yes or the first option, and nobody gets a notification. Leave out the `enroll` call: a sandbox key can't connect a customer. Signed callbacks need a live key.
- For [personal reminders](#personal-reminders) on your own phone: the Agent, Agent Pro or Team plan.
- For push notifications to your website's visitors, with the subscriber, campaign and template calls: a website plan, from $29 a month.

All plans are on the [pricing page](https://pushary.com/pricing?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme).

## What your users get

1. They open the link from `enroll()` once. It shows your product's name and logo and connects their phone.
2. When your agent calls `decisions.ask()`, a push notification titled with your product name arrives, such as **Acme needs your approval**. On iPhone, yes or no works from the lock screen. Choices and typed answers open the app.
3. Your code gets the answer. A denial, an expired question or no answer at all gives `approved: false`.
4. If they miss the push and you turned on calls, Pushary phones them and reads the approval. A spoken yes or no reaches your code like a tap. See [Ring the end user when nobody answers](#ring-the-end-user-when-nobody-answers).

Pushary hosts the phone delivery, the decision record, the webhooks and the [audit log](https://pushary.com/docs/agents/audit-log?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme). Your app keeps its own sign-in, the `externalId` for each user and the action itself.

Use the same `externalId` when you connect a customer, ask them a question, or erase their data. It must contain at least one non-space character and fit within 256 UTF-16 code units. Spaces around an otherwise valid ID are part of the ID. An emoji can count as two units.

## Installation

```bash
npm install @pushary/server
# or
yarn add @pushary/server
# or
pnpm add @pushary/server
# or
bun add @pushary/server
```

## Quick Start

```typescript
import { createPusharyServer } from '@pushary/server'

const pushary = createPusharyServer({ apiKey: process.env.PUSHARY_API_KEY! })

const { universalLink } = await pushary.enroll('user-123')
// Once per user: show universalLink as a button or QR code.
// The link connects one phone app and one browser at most, and lasts a day.
// enroll('user-123', { expiresInSeconds: 600, confirmDevice: true }) is stricter.

const { approved } = await pushary.decisions.ask({
  externalId: 'user-123',
  question: 'Issue a $50 refund?',
  type: 'confirm', // confirm | select | input
})
if (approved) await issueRefund()
```

That is the whole integration: connect a user's phone once, then ask them whenever
your agent needs a yes. `ask()` creates a fresh decision per call and waits until the
person answers or the deadline passes (55 seconds by default). For a yes/no question,
`approved` is true only when the person said yes, so a declined, expired or unanswered
decision blocks the action. For a `select` or `input` question, `approved` means the
person answered, so read `value` before you act. Callbacks follow the same rule from
2.12.3, using the `type` the callback carries. For longer waits, see [Decisions (lower-level)](#decisions-lower-level).

## API Key

The server SDK requires your full API key (`pk_xxx.xxx`) which includes the secret portion. 

**Never expose this in client-side code.**

Get one from [Partner onboarding](https://pushary.com/onboarding/partner?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=partner-start). [Get your API key](https://pushary.com/docs/agents/api-key?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme) explains which key to use where.

## Push notifications quick start

```typescript
import { createPusharyServer } from '@pushary/server'

const pushary = createPusharyServer({
  apiKey: process.env.PUSHARY_API_KEY,
})

await pushary.notifications.send({
  title: 'Hello!',
  body: 'Your order has shipped',
  subscriberIds: ['sub_123'],
})
```

## Resources

### Subscribers

```typescript
const { data, hasMore, nextCursor } = await pushary.subscribers.list({
  limit: 100,
  status: 'active',
})

const subscriber = await pushary.subscribers.get('sub_123')

await pushary.subscribers.update('sub_123', {
  tags: ['vip', 'newsletter'],
  externalId: 'user-456',
})

await pushary.subscribers.delete('sub_123')

const count = await pushary.subscribers.count()
```

### Campaigns

```typescript
const { data } = await pushary.campaigns.list()

const campaign = await pushary.campaigns.create({
  name: 'Welcome Campaign',
  title: 'Welcome!',
  body: 'Thanks for subscribing',
  actionUrl: 'https://example.com/welcome',
})

await pushary.campaigns.send(campaign.id)

await pushary.campaigns.pause(campaign.id)
await pushary.campaigns.resume(campaign.id)

const stats = await pushary.campaigns.stats(campaign.id)
```

### Templates

```typescript
const { data } = await pushary.templates.list()

const template = await pushary.templates.create({
  name: 'Order Update',
  title: 'Order {{orderId}} Update',
  body: 'Your order status: {{status}}',
})

await pushary.templates.update(template.id, {
  body: 'Your order {{orderId}} is now {{status}}',
})

await pushary.templates.delete(template.id)
```

### Notifications (Direct Send)

```typescript
await pushary.notifications.send({
  title: 'Flash Sale!',
  body: '50% off everything',
  url: 'https://example.com/sale',
  subscriberIds: ['sub_123', 'sub_456'],
})

await pushary.notifications.send({
  title: 'New Message',
  body: 'You have a new message',
  externalIds: ['user-123'],
})

await pushary.notifications.send({
  title: 'VIP Exclusive',
  body: 'Special offer just for you',
  tags: ['vip'],
})
```

### Decisions (lower-level)

For long waits or your own resume logic, use `create` + a webhook or `get`, and
`verifyTimestampedWebhookSignature`. Full guide: [Answers that come later](https://pushary.com/docs/agents/build/answers-later).

```typescript
import { TIMESTAMPED_SIGNATURE_HEADER, verifyTimestampedWebhookSignature } from '@pushary/server'

// Create (async by default). Always pass an idempotencyKey.
const decision = await pushary.decisions.create({
  externalId: 'user-123',
  question: 'Publish this to your public profile?',
  type: 'confirm',                      // confirm | select | input
  callbackUrl: 'https://yourapp.com/webhooks/pushary',
  idempotencyKey: 'run-abc-step-3',
})

// Resume from the webhook, or poll durably.
const state = await pushary.decisions.get(decision.decisionId, { wait: 30 })
if (state.answered) console.log(state.value)

// Relay an answer collected in your own app. answeredBy (2.23.0 or later) is
// your own user id; reads and webhooks return it as { kind: 'partner_user', partnerUserId }.
await pushary.decisions.answer(decision.decisionId, 'yes', { answeredBy: 'user-123' })

// Verify a webhook callback (fetch the secret once and cache it). Pass the
// Pushary-Signature header: it is refused once it is more than 5 minutes old,
// and a value without a timestamp is refused too.
const { webhookSecret } = await pushary.decisions.getWebhookSecret()
const ok = verifyTimestampedWebhookSignature(rawBody, req.header(TIMESTAMPED_SIGNATURE_HEADER), webhookSecret)
```

### Ring the end user when nobody answers

Since 2.11.0. If you turned on phone calls in **Calls**, an unanswered decision can ring the end user, once they turned calls on in the Pushary app and confirmed their number. Without `escalate`, the default from your Calls settings applies. `escalate: { call: false }` never calls. `escalate: { call: { afterSeconds } }` rings that many seconds after the decision opens (60 to 3,600). Only a full-access key can ask for a call: a bound or agent key may send only `call: false`, and without `escalate` it never calls.

The call opens with "Hi Sam, this is Pushary calling for Acme." and asks about yes-or-no decisions (`type: 'confirm'`). Acme is your brand name, and no call rings until you confirm that name on the Calls page. Calls speak English, German, French or Dutch and reach the countries listed on [pushary.com/calls](https://pushary.com/calls?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme). Partner Launch, Growth and Scale include 30, 300 and 1,000 call minutes a month; past that, calls are metered up to a monthly spend cap you set. Calls start once your Partner plan is paid. During the trial your users can still turn calls on and take the free test call. Outside the end user's calling hours (8 to 21 by default) a call waits for the next window if the decision is still open then, and past their daily call limit it does not ring. With about 20 seconds of ringing and up to 3 minutes of talk after the delay, keep the decision open, and keep waiting for its answer, for at least 6 minutes after it opens.

```typescript
const decision = await pushary.decisions.create({
  externalId: 'user-123',
  question: 'Refund 240 EUR to order 1182?',
  escalate: { call: { afterSeconds: 120 } },
  idempotencyKey: 'refund-1182',
})
// decision.phoneCall: { status: 'planned' | 'waiting_for_calling_hours', ringsAt }
// or decision.phoneCallNotPlanned: { reason }, for example 'calls_off', 'no_confirmed_number' or 'expires_before_call'

const { callsOn, numberConfirmed, country } = await pushary.endUsers.callStatus('user-123')
```

`escalate` is part of the idempotency key's payload: a retry with a different `escalate` is refused with 409. An answer given on a call has `answeredVia: 'voice_call'` on `get()` and in the callback. When the end user says yes with a condition, the decision is recorded as a deny and `note` carries their words. `callStatus` never returns the number, and throws a 404 `PusharyApiError` for an end user who never connected.

### Ask a fallback person when the end user does not answer

Since 2.18.0. `fallback` sends the same question as a push to someone else if the end user has not answered after `afterSeconds` (60 to 86,400, less than the answer time). Name one end user who connected a device on your site, or a team target: every workspace member in a role, or one member by user id. Whoever answers first decides, and the question closes for the other. Without `afterSeconds`, the fallback delay on the matching rule applies. A full-access key can send either target. A key bound to one end user can send a `team` fallback but not an `externalId`. The fallback end user cannot be the end user the decision is for.

```typescript
const decision = await pushary.decisions.create({
  externalId: 'user-123',
  question: 'Refund 240 EUR to order 1182?',
  fallback: { externalId: 'manager-7', afterSeconds: 600 },
})
// decision.fallback: { status: 'scheduled', afterSeconds: 600, sendsAt, externalId: 'manager-7' }

const later = await pushary.decisions.get(decision.decisionId)
// later.answeredBy: { kind: 'end_user', externalId } or { kind: 'fallback', externalId | userId }
```

A team target looks like `{ team: { targetKind: 'role', targetRole: 'admin' } }`. When the fallback is sent your events URL gets `decision.fallback_sent`; when the person has no device, or the team has nobody with the app, the question stays with the end user and the event is `decision.fallback_undeliverable`. `fallback` is part of the idempotency key's payload.

Since 2.19.0 the adapter kernel in `@pushary/server/adapters` takes `fallback` in `PusharyAdapterConfig` and `PusharyGateConfig`, so every framework adapter built on it can send one.

### Remind the end user once before the decision expires

Since 2.26.0. `remind` sends the end user the same push once more after `afterSeconds` (at least 60, less than the answer time) if the decision is still waiting. It needs `externalId`. An answered, cancelled or expired decision is never reminded, and no answer still counts as no. The result carries `reminder` with `sendsAt` and `afterSeconds`. Only a phone is reminded: if the first push went to Slack or email, or was queued after `sendsAt`, no reminder is sent.

```typescript
const decision = await pushary.decisions.create({
  question: 'Send 38 follow-up emails?',
  externalId: 'user_42',
  expiresInSeconds: 3600,
  remind: { afterSeconds: 600 },
})
```

### Ask about a whole batch with one notification

Since 2.27.0. Give every decision in a batch the same `group` and `externalId`, and the end user gets one push that opens a list, with Approve and Deny on each yes or no row. Tapping a row opens that request in full. A request with a `presentation`, picture or video has to be opened before it can be answered. Each decision keeps its own answer and webhook, and there is no approve all. Decisions join for ten minutes while the first is still pending. Needs a Partner Launch, Growth or Scale plan. A sandbox key accepts `group` on any plan and runs the same checks, but sends no push and opens no list. Not with `remind`, `escalate` or `fallback`.

```typescript
const group = { id: 'run-7', summary: `Send ${drafts.length} follow-up emails` }
const decisions = await Promise.all(drafts.map((draft) => pushary.decisions.create({
  question: `Send to ${draft.to}?`,
  context: draft.body,
  externalId: 'user_42',
  group,
  idempotencyKey: `run-7:${draft.id}`,
})))
```

### Confirm the device before it gets decisions

A connect link can be forwarded, and the first device to open it is connected. To check who connected before any decision reaches them, ask for confirmation:

```typescript
const { universalLink } = await pushary.enroll('user-123', { confirmDevice: true })

// Later, after your own check (for example, the user confirms in your app):
const { devices } = await pushary.endUserDevices('user-123')
const waiting = devices.find((device) => device.status === 'awaiting_confirmation')
if (waiting) await pushary.confirmEndUserDevice('user-123', waiting.id)
```

Until you confirm it, the device receives no decision and is not counted as reachable.

### Name a connection

When one person approves for more than one business, give each business its own end user ID and its own `label` (2.30.0 or later). Use that ID for the business's links, decisions, leads and creatives:

```typescript
const cafe = await pushary.enroll('user-123:cafe-milano', { label: 'Café Milano' })
const bar = await pushary.enroll('user-123:bar-roma', { label: 'Bar Roma' })
```

Both stay connected side by side in the phone app. A browser holds one connection to your product, so opening the second link in the same browser moves it to that business.

The phone app shows the label beside your company name. A second link for the same ID on the same phone only renames that connection. The label is one line of up to 60 characters. Anything else throws a `PusharyApiError` with `status` 400 and `code` `invalid_label`. Leave it out and nothing changes. Older app versions do not show it.

### Images and video

On the Partner plan a decision can carry up to two images and one video. `decisions.uploadMedia(file, label)` reserves an upload with the file's `type` and `size`, PUTs the bytes to the signed storage URL and returns `{ id, label }`. Pass the results as `images` and `video` (2.21.0 or later). To upload the bytes from somewhere else, `decisions.reserveMediaUpload({ contentType, bytes })` returns `{ id, url, headers, kind }` without uploading (2.22.0 or later): PUT the exact bytes to `url` with `headers`, leaving out `content-length` if your client sets it.

```typescript
import { readFile } from 'node:fs/promises'

const still = await pushary.decisions.uploadMedia(
  new Blob([await readFile('spring-sale.png')], { type: 'image/png' }),
  'Feed creative',
)
const cut = await pushary.decisions.uploadMedia(
  new Blob([await readFile('spring-sale-15s.mp4')], { type: 'video/mp4' }),
  '15 second cut',
)

const result = await pushary.decisions.ask({
  question: 'Publish the Spring Sale ad to Instagram, budget $200?',
  externalId: 'user-123',
  images: [still],
  video: cut,
})
```

Images are PNG, JPEG or WebP up to 2 MiB. Video is MP4, WebM or QuickTime up to 32 MiB. Files expire 48 hours after upload. `get()`, and `list()` since 2.33.0, return signed links under `media` while the decision is pending or answered; they are bearer links, so keep them out of logs. A failed reservation throws `PusharyApiError` with the server's `code` (for example `media_budget_exhausted` on HTTP 429). A bound key whose end user spent their daily media limit, shared by every key bound to that end user, gets `media_key_budget_exhausted`, also on HTTP 429. A failed upload to storage throws with `code: 'media_upload_failed'`.

For the standard ask flow (not Partner), `pushary.askImages.upload(file, label)` uploads a screenshot through `POST /api/v1/server/ask/images` and returns the same `{ id, label }` shape. `pushary.askAttachments.upload(file, label)` (2.24.0 or later) uploads an image, a video (MP4, WebM or QuickTime, up to 32 MiB) or a file (PDF, MP3, M4A, WAV or OGG, up to 16 MiB) through `POST /api/v1/server/ask/attachments`. Pass the result as `images`, `video` or `files` on `POST /api/v1/server/ask`, matching the file's kind.

### When the agent was stopped

If the workspace kill switch is on, `create()` and `ask()` return `status: "stopped"` with `answered: false`. No decision was opened and nobody was asked. The `decisionId` in that result names nothing: do not poll, answer or cancel it, and do not park a run on a callback. `ask()` returns at once and `approved` is `false`. End the turn.

```ts
import { DENIED_STOPPED } from '@pushary/server/adapters'

const decision = await pushary.decisions.create({ question: 'Refund order 42?', externalId: 'user-123' })
if (decision.status === 'stopped') throw new Error(DENIED_STOPPED)
```

The type of `status` on `create()` and `ask()` results is `CreatedDecisionStatus`, which is `DecisionStatus | 'stopped'`. When you upgrade, an exhaustive `switch` over either result needs a new `case 'stopped'`, and a variable, field or parameter typed `DecisionStatus` that receives that status must become `CreatedDecisionStatus`. `get()`, `list()` and `answer()` never return it and keep `DecisionStatus`. A `get()` with `wait`, on a decision that was open when the agent was stopped, can return `cancelled` with `handoffAction: 'stop'`. Since 2.7.1, with a Pushary server from this deploy onward, an `ask()` that was waiting when the agent was stopped returns `stopped` too, so `createGate`, `protect`, `authorize` and `describeAnswer` tell the agent to end its turn instead of reporting that nobody answered. The `decisionId` in that `ask()` result names the decision that was cancelled; `authorize()` returns `decisionId: null` for any stopped ask. `evaluateAuthorization()` on a stopped site returns `requires_human` with `stopped: true` and `handoffAction: 'stop'`: if you send `requires_human` to your own approver, stop instead.

### List decisions

`decisions.list()` returns customer decisions newest first, within your plan's retention window. Bound keys only see their own customer. Sandbox tests and Pushary's internal preview/onboarding recipients are excluded. Status is `pending`, `answered`, `expired`, or `cancelled`.

```ts
const page = await pushary.decisions.list({ externalId: 'user-123', limit: 50 })
const next = page.nextCursor
  ? await pushary.decisions.list({ externalId: 'user-123', limit: 50, cursor: page.nextCursor })
  : null
```

Pass `nextCursor` unchanged with the same filters. It is opaque; malformed cursors return HTTP 400.

### Helpers

Four exports that the flows above rely on. Signatures are given because guessing
them is easy to get wrong: `deterministicKey` takes an **array**, and `isApproved`
reads a decision's `status`/`value`, not an `answer` field.

```typescript
import {
  deterministicKey,
  isApproved,
  parseDecisionCallback,
  SIGNATURE_HEADER,
  TIMESTAMPED_SIGNATURE_HEADER,
  verifyTimestampedWebhookSignature,
} from '@pushary/server'

// deterministicKey(parts: readonly string[]): string
// A stable idempotency key from the parts that identify one logical step. Same
// parts in, same key out, so a retried run reuses its decision instead of asking
// the human twice.
const idempotencyKey = deterministicKey(['run-abc', 'step-3', 'user-123'])

// isApproved(decision: { status, type?, value }): boolean
// For confirm: true only for an affirmative answer. For select/input: true
// means answered, not permission to act. Check the actual value for those types.
isApproved({ status: 'answered', type: 'confirm', value: 'yes' })  // true
isApproved({ status: 'answered', type: 'confirm', value: 'no' })   // false
isApproved({ status: 'pending', type: 'confirm', value: null })    // false

// TIMESTAMPED_SIGNATURE_HEADER: 'pushary-signature', `t=<unix seconds>,v1=<hex
//   HMAC-SHA256 of "<t>.<raw body>">`. verifyTimestampedWebhookSignature checks
//   it against a 300 second tolerance and refuses any value without a timestamp.
// SIGNATURE_HEADER: 'x-pushary-signature', the HMAC of the body alone. Still
//   sent, and verifyWebhookSignature still accepts it, but it gives no replay
//   protection: a captured callback can be resent later. verifyWebhookSignature
//   also accepts that value in the header above, so a captured callback can be
//   replayed through it too. Use verifyTimestampedWebhookSignature.
// parseDecisionCallback(rawBody: string): DecisionCallback | null
//   Takes the RAW body string, not a parsed object, and returns null if the
//   payload is not a well-formed callback. Verify the signature first.
app.post('/webhooks/pushary', async (req, res) => {
  const rawBody = req.rawBody.toString('utf8')
  if (!verifyTimestampedWebhookSignature(rawBody, req.header(TIMESTAMPED_SIGNATURE_HEADER), webhookSecret)) {
    return res.sendStatus(401)
  }

  const callback = parseDecisionCallback(rawBody)
  if (!callback) return res.sendStatus(400)

  // A callback carries { correlationId, answer, value, answeredAt }, and since
  // 2.11.0 answeredVia and note when the server sends them. Since 2.20.0 answeredBy says
  // whether the end user or the fallback person answered, when the server sends it. It has no
  // `status` field, so it is not an isApproved() argument. Reaching this point
  // already means the decision was answered, so judge the value directly, or
  // re-read the decision if you want isApproved to do it for you.
  // Look up callback.correlationId in your own records and queue that saved step once.
  // The same callback can arrive twice, so never run the action here.
  if (callback.value === 'yes') await queueApprovedStep(callback.correlationId)

  res.sendStatus(200)
})
```

### Disconnect events

Set an events URL in **Agent settings > Webhooks** to learn when an end user disconnects. `parseEnrollmentEvent(rawBody)` returns `{ event, eventId, externalId, channel, occurredAt }`, or `null` for any other body. Verify the signature first, with the same secret as decision callbacks.

```typescript
import { parseEnrollmentEvent, TIMESTAMPED_SIGNATURE_HEADER, verifyTimestampedWebhookSignature } from '@pushary/server'

app.post('/webhooks/pushary-events', async (req, res) => {
  const rawBody = req.rawBody.toString('utf8')
  if (!verifyTimestampedWebhookSignature(rawBody, req.header(TIMESTAMPED_SIGNATURE_HEADER), webhookSecret)) {
    return res.sendStatus(401)
  }

  const event = parseEnrollmentEvent(rawBody)
  // Retries repeat the same eventId. Record it before you act.
  if (event) await recordDisconnect(event.eventId, event.externalId, event.channel)

  res.sendStatus(200)
})
```

To also learn when an end user's phone or Mac connects, turn on **Also send connect events** under the URL, then use `parseConnectionEvent(rawBody)` (2.13.0 or later). It returns both kinds, with `event` set to `enrollment.connected` or `enrollment.disconnected`. `parseEnrollmentEvent` keeps returning only disconnects.

```typescript
const event = parseConnectionEvent(rawBody)
if (event?.event === 'enrollment.connected') await markReachable(event.externalId, event.channel)
if (event?.event === 'enrollment.disconnected') await markUnreachable(event.externalId, event.channel)
```

To learn when a question runs out of time with no answer, turn on **Also send an event when a question expires** under the URL, then use `parseDecisionExpiredEvent(rawBody)` (2.28.0 or later). It returns `decisionId`, `externalId`, `eventId` and `occurredAt`. An expired question is never an approval.

```typescript
const event = parseDecisionExpiredEvent(rawBody)
if (event) await markUnanswered(event.eventId, event.decisionId)
```

To show approvals in your own app, turn on **Also send events when a question opens and closes** under the URL, then use `parseDecisionLifecycleEvent(rawBody)` (2.32.0 or later). It returns `decision.requested` when a question starts waiting and `decision.closed` when it is answered, cancelled or expires. Neither holds the question or the answer, and `outcome: 'answered'` can be a yes or a no. Read the decision before you act.

```typescript
const event = parseDecisionLifecycleEvent(rawBody)
if (event) {
  const decision = await pushary.decisions.get(event.decisionId)
  if (decision.status === 'pending') await notifyUser(event.externalId, event.decisionId)
  else await removeNotification(event.externalId, event.decisionId)
}
```

### Send an end user a message

Send one of your end users a plain message, with no question attached, on their phone or Mac. Requires the Partner plan and a live full-access key. Bound keys cannot send messages.

```typescript
const sent = await pushary.endUsers.message('user-123', { title: 'Refund sent', body: 'Your refund of 40 EUR went out today.' }, { idempotencyKey: 'refund-8812' })
// { messageId, externalId, createdAt, idempotent, pushedDevices, metered }
```

The title can be up to 120 characters and the body up to 1,000. Each end user receives at most 20 an hour, counted together with lead alerts and creatives. Each message counts as one decision request. A retry with the same `idempotencyKey` and content returns the first message with `idempotent: true` and is not counted again. It is pushed again only if no device received the first push (`pushedDevices: 0`). The message stays in the end user's inbox until your plan's retention ends.

### Show an end user their leads

Needs a version later than 2.27.0, the Partner plan and a live full-access key. Your end user sees their leads in the Pushary phone app once you switch **Leads** on in the dashboard, under Settings, Customer app.

```typescript
const { lead, clientCanSee } = await pushary.endUsers.leads.upsert('user-123', 'crm-8812', {
  name: 'Ada Lovelace',
  company: 'Analytical Engines',
  email: 'ada@example.com',
  phone: '+44 20 7946 0958',
  fields: [{ label: 'Budget', value: '5,000 EUR' }],
  notify: true,
})

const { leads, nextCursor } = await pushary.endUsers.leads.list('user-123')
await pushary.endUsers.leads.remove('user-123', 'crm-8812')
```

The second argument is your own id for the lead. Sending it again replaces the whole lead, and the same content changes nothing. Only `name` is required. `notify: true` sends one push when the lead is new and counts as one decision request. Without it a lead is free and silent. Each end user can have 1,000 leads. While the switch is off, leads are stored without a push and `clientCanSee` is `false`.

### Ask an end user to sign off a creative

Needs a version later than 2.27.0, the Partner plan, a live full-access key and the **Creatives** switch. The end user approves the creative in the Pushary phone app or writes what to change.

```typescript
const picture = await pushary.decisions.uploadMedia(file, 'Feed, 1080 x 1080')

const { creative } = await pushary.endUsers.creatives.request('user-123', 'spring-post-1', {
  title: 'Spring campaign, post 1',
  body: 'Goes live on Monday at 9:00.',
  images: [picture],
  url: 'https://agency.example/previews/spring-1',
})
// creative.version is 1 and creative.status is 'waiting'

const { status, version, note } = await pushary.endUsers.creatives.get('user-123', 'spring-post-1')
await pushary.endUsers.creatives.withdraw('user-123', 'spring-post-1')
```

New content under the same id makes a new version that waits again. Each version sends one push and counts as one decision request. The same content changes nothing and is free. That includes the files: when you retry, send the upload you already have, because uploading a file again makes it new content. Up to 6 images and one video come from `decisions.uploadMedia`, and stay as long as the creative does.

The answer goes to your events URL. Verify the signature first, as for [disconnect events](#disconnect-events), and publish only the version that was approved:

```typescript
const event = parseCreativeAnsweredEvent(rawBody)
// { event: 'creative.answered', eventId, externalId, creativeId, version, answer, note, occurredAt }
if (event?.answer === 'approved' && event.version === post.sentVersion) await publish(post)
```

The full reference is in [Customer app](https://pushary.com/docs/agents/embed#customer-app).

### Erase an end user

When one of your customers asks you to delete their data, erase them from your server with your full-access key. If you gave them one ID per business, erase each ID. Requires the Partner plan.

```typescript
const erasure = await pushary.endUsers.erase('user-123')
// { erased: true, erasureId, externalId, erasedAt, cancelledDecisions, removed: { phones, macs, browsers, decisions, ... } }
```

This removes their phones, Macs and browser subscriptions, deletes their decision and notification history, their messages, leads and creatives, and refuses connect links you already sent them. Decisions still waiting are cancelled first, so a waiting agent gets a cancellation, never an approval. A second call returns the same shape with zero counts. Pushary keeps a record that the erasure happened (when, which key, the counts), with no question text or answers in it and only a one-way hash of the id.

### Rules for your end users' actions

Rules let policy answer `authorize()` without asking a person. Use your full-access key. Requires the Partner plan. Since 2.15.0.

```typescript
const rule = await pushary.authorizationRules.create({
  toolPattern: 'refund.create',
  effect: 'allow',
  conditions: [{ parameter: 'amount', operator: 'lt', value: 50 }],
})

await pushary.authorizationRules.list()
await pushary.authorizationRules.update(rule.id, { enabled: false })
await pushary.authorizationRules.delete(rule.id)

const check = await pushary.evaluateAuthorization({
  toolName: 'refund.create',
  parameters: { amount: 20 },
  dryRun: true,
})
// { verdict: 'allow', policy: 'refund.create', authorizationId: null, dryRun: true }
```

A rule that asks a person can also set `expiresInSeconds`, how long they have to answer, and `callAfterSeconds`, when to phone them (2.16.0 or later). When time runs out, the action is not approved.

Set `requireDeviceUnlock: true` on the rule, or on one `decisions.create`, to ask for Face ID, a fingerprint or the passcode in the Pushary app before a yes counts (2.28.0 or later). The end user needs the Pushary phone app 1.0.99 or later. A no works from anywhere.

It can also name a fallback person with `fallbackTeam` and `fallbackAfterSeconds` (2.18.0 or later): if the end user has not answered by then, those workspace members get the question too.

Pass `externalId` on create to make a rule for one enrolled end user (2.17.0 or later). When one of their rules names an action, only their rules decide it for them; otherwise your workspace rules do. `list({ externalId })` returns only that person's rules. Each end user can have 50 rules.

A dry run records nothing. See [Rules for your end users' actions](https://pushary.com/docs/agents/rules).

## Writing a framework adapter: `@pushary/server/adapters`

Customers answer in the native Pushary app. Confirm, select, and input questions keep their existing meanings; a choice or typed answer is data, not permission to execute a protected tool. Enroll the customer from trusted application identity before asking. Legacy web links remain an optional delivery path.

Both blocking and durable adapter calls accept `DecisionSubject` fields, including `parameters` and `presentation`, plus expiration, reachability, and placeholder settings. Durable calls require an operation-specific idempotency key; persist the returned decision ID alongside the framework's suspended run. Verify callbacks and read the authoritative decision before resuming that run.

For an explicit human gate, set `policy: false`. The gate keeps the full review subject and binds its decision key to the run, call, recipient, question, and complete JSON arguments. `decisionFingerprint(value)` exposes the same stable JSON fingerprint for deferred bindings. It rejects cycles, nonfinite numbers, and non-JSON objects instead of silently dropping action details.

**Upgrade handling:** version 2.1 changes human gate keys. Finish already-started operations on the SDK version that created them, or migrate their persisted bindings explicitly. Do not replay previously executed operations through the new key scheme. A fingerprint identifies the proposed action; the application's execution record and framework persistence still own recovery after an uncertain tool execution.

Every official Pushary adapter (`@pushary/eve`, `@pushary/ai-sdk`,
`@pushary/langgraph`, `@pushary/mastra`, `@pushary/openai-agents`,
`@pushary/claude-agent-sdk`, `@pushary/codex-app-server`) is a thin binding
over one shared kernel, and that kernel is public. If you run an in-house harness, or
a framework we have not shipped for, this is the same surface they are built on.

```typescript
import { createAdapterKernel, renderApprovalQuestion } from '@pushary/server/adapters'

const kernel = createAdapterKernel('the Acme helpers')

// blocking ask; idempotency and the fail-closed result are already handled
export const askHuman = kernel.askExternalUser

// durable create, for a framework that parks its own run and resumes on a webhook
export const openDecision = kernel.createDurableDecision

// an enforced gate: build it once, call it per tool call
const gate = kernel.createGate({ apiKey: process.env.PUSHARY_API_KEY! })

export const approve = async (toolName: string, callId: string, input: unknown) => {
  const decision = await gate({
    toolName,
    callId,
    sessionId: currentRunId,
    question: renderApprovalQuestion(toolName, input),
    externalId: kernel.requireExternalId(currentUserId),
    // optional: lets a rule decide on the arguments, not only the action name
    input,
  })
  return decision // { approved: true } | { approved: false, reason }
}
```

The gate asks your policy before it asks a person. A rule that names the action
resolves it with nobody paged: `allow` returns approved and opens no decision, `deny`
returns a reason the model reads, and anything no rule names still asks. A site with
no rules behaves exactly as before, because a rule has to name the action and `*` is
never selected. Pass `policy: false` to restore the always-ask gate.

The label passed to `createAdapterKernel` is what appears in the error when a key or
an end-user is missing, so it names your helpers rather than ours.

### One protected action: `protect()`

`createGate` answers a yes/no. `protect()` is that plus running the thing, so the
authorize, escalate and execute steps stop being three pieces of plumbing in your
business code.

```typescript
const protect = kernel.protect({ apiKey: process.env.PUSHARY_API_KEY! })

const outcome = await protect({
  action: 'refund.create',
  target: 'order_4471',
  externalId: customer.id,
  facts: { amount: 4800, currency: 'EUR' },   // what a rule may decide on
  callId: attemptId,
  runId: sessionId,
  run: () => stripe.refunds.create({ charge, amount: 4800 }),
})

outcome.ok ? outcome.result : outcome.reason
```

A rule that names `refund.create` resolves it with nobody paged. Anything no rule
names asks a person. `run` is called only after the action is authorized, and an
error it throws is not caught: reporting it as `ok: false` would be
indistinguishable from a refusal.

`protect()` is **at most once**. The decision is idempotent: a replay of the same
`runId` + `callId` + action lands on the same approval instead of asking twice: and
the approval is then spent against a durable permit before `run` is called. A retry, a
concurrent worker and a resumed run all reach the same permit and exactly one of them
proceeds; the rest come back `ok: false` with a reason worded to stop the model rather
than invite another attempt.

The permit is bound to the exact subject that was authorized: the action, its target,
the actor, the environment, the end-user and every fact you sent: so changing the
amount between the approval and the execution leaves you with no permit for the action
you now want to run. `protect()` then records `succeeded` or `failed` against it; a
process that dies mid-action leaves the permit unresolved, which is visible and
reconcilable, rather than an action that ran twice, which is not.

The two calls underneath are public if you own your own execution path:
`pushary.consumeAuthorization(binding)` and `pushary.recordExecution({ permitId,
outcome, summary })`. A refusal carries a `refusal` you can branch on:
`not_authorized`, `action_mismatch`, `expired`, `already_consumed` or `stopped`.
`stopped` means the agent was stopped in Pushary: end the turn, do not ask again.

Python is the same two-step surface: `protect = kernel.create_protect()`, then
`protect(action, run, external_id=..., call_id=..., run_id=...)`. Building it once is
what makes a missing key raise where the protector is defined rather than on the
first action.

A runnable end-to-end version, against the sandbox and with no phone involved, is
in [`examples/protected-action.ts`](./examples/protected-action.ts).


Also exported: `describeAnswer` (turn an outcome into an instruction the model cannot
misread), `resolveTimestampedPusharyCallback` (verify the `Pushary-Signature`
header and parse a webhook in one call, refusing a body-only signature and a replay),
`resolvePusharyCallback` (the same without replay protection, kept for existing
routes), `idempotencyKeyFor`, and `isAffirmative`. Python names them
`resolve_timestamped_pushary_callback` and `resolve_pushary_callback`.

Python has the same surface as `pushary.adapters`:

```python
from pushary.adapters import AdapterKernel, render_approval_question

kernel = AdapterKernel("the Acme helpers")
ask_human = kernel.ask_human
gate = kernel.create_gate()
```

`create_gate(policy=False)` is the same escape hatch. Neither language evaluates a
rule locally; the verdict is the server's, so the two cannot disagree about what a
policy means.

Both give you what the shipped adapters have: idempotency keyed on the call so a
replay never asks twice, a denial reason the model can read, and silence treated as a
no.

## Handling errors

Every non-2xx response throws a `PusharyApiError`. It extends `Error`, so existing
`catch (e) { e.message }` code is unaffected, and it carries the status so you can
tell "stop and re-authenticate" from "back off and retry" without matching on
message text.

```typescript
import { PusharyApiError } from '@pushary/server'

try {
  await pushary.notifications.send({ title: 'Deploy finished' })
} catch (err) {
  if (err instanceof PusharyApiError) {
    if (err.isAuthError) throw err          // 401/403: key is bad or revoked, do not retry
    if (err.isRateLimited) return backOff() // 429
    if (err.isServerError) return retry()   // 5xx
    console.error(err.status, err.code, err.message) // 4xx: your request, fix the call
  }
  throw err
}
```

`status`, `statusText`, `code` and `body` are all readable; `code` and `body` are
present only when the API sent them.

## TypeScript

Full TypeScript support with exported types:

```typescript
import {
  createPusharyServer,
  type Subscriber,
  type Campaign,
  type Template,
  type SendNotification,
} from '@pushary/server'
```

## Security

- API keys are site-scoped (each site has isolated VAPID keys)
- Keys should be stored in environment variables
- Rotate keys via dashboard if compromised

## License

MIT. See `LICENSE`.

## Retries and deadlines

For retries of one business operation, pass `idempotencyKey: deterministicKey([runId, stepId, userId])`. Independent asks get fresh keys, even with identical questions. Shared adapter durable creates require this key; missing keys fail before a request is sent. Keep a run ID unique per operation and stable across its retries.

A positive `timeoutMs` covers creation and polling. `timeoutMs: 0` retains create-only behavior. A timeout during creation throws; retry with the same explicit key to recover the decision. A timeout during polling returns the known pending decision ID for later `get()` or a webhook. While polling, a network failure, 429 or 5xx is retried until the deadline, honouring `Retry-After`. Any other API error throws a `PusharyApiError` whose `decisionId` names the decision that is still open. `signal` cancels the local wait and throws; it does not cancel the remote decision. Other HTTP calls use `requestTimeoutMs` (65 seconds by default).

### Upgrading to 2.0

Upgrade the framework adapter alongside this SDK. Durable helpers now require an explicit `idempotencyKey` tied to the run and step. The 0.3 LangGraph, Mastra and OpenAI adapters support this contract. Earlier adapters must keep the 1.x SDK until migrated. Independent blocking calls no longer deduplicate by question text.

### Cancel decision HTTP work

`decisions.create(data, { signal })`, `decisions.get(id, { wait, signal })`, and
`decisions.cancel(id, { signal })` accept an optional `AbortSignal`. The HTTP
`requestTimeoutMs` still applies when a caller signal is present, including while
reading the response body. Caller cancellation preserves its abort reason;
HTTP deadline expiry raises `TimeoutError`. These calls do not retry internally.
Aborting HTTP work does not withdraw a server-side decision: cancel its known ID
with a separate cleanup signal. A lost create response may leave a decision until
its configured expiration.

## Personal reminders

On an active Agent workspace, `pushary.reminders.schedule({ body: 'Check the deploy', inMinutes: 30 })` saves a one-time reminder that survives the agent exiting. Use `at` with an explicit UTC offset for calendar times, up to 30 days away. `pushary.reminders.list()` lists your pending reminders; `pushary.reminders.cancel(id)` cancels one before dispatch starts. Confirm the returned `reminder.fireAt`. Delivery requires a connected phone and can be about a minute late. These personal reminders do not schedule agent work or Partner customer campaigns.

Personal reminder bodies must fit 180 UTF-16 units after secret redaction (most emoji use two); titles must fit 100. Oversized text is rejected. Listing and cancelling accepted reminders remain available when billing access closes.

## Links

- [Human in the loop for AI agents](https://pushary.com/human-in-the-loop?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme), with one page per framework.
- [Builder quickstart](https://pushary.com/docs/agents/build/quickstart?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme) and the full [Partner guide](https://pushary.com/docs/agents/embed?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme).
- [Server SDK for website push notifications](https://pushary.com/docs/web-push/server-sdk/installation?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme): subscribers, campaigns and templates.
- [Partner plan](https://pushary.com/partners?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme), from $99 a month.
- [Browser demo](https://pushary.com/try?utm_source=github&utm_medium=oss-adapter&utm_campaign=pushary-server&utm_content=readme) of one approval.
- Built on this SDK: the [Vercel AI SDK](https://github.com/Pushary/pushary-ai-sdk), [LangGraph](https://github.com/Pushary/pushary-langgraph) and [OpenAI Agents SDK](https://github.com/Pushary/pushary-openai-agents) adapters. The [Python SDK](https://github.com/Pushary/pushary-python) has the same enroll and decision calls, and the [browser SDK](https://github.com/Pushary/pushary-sdk) collects website subscribers.
