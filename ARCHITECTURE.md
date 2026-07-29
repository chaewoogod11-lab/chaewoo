# Phase 1–4 Architecture

## Decision

The MVP is a modular full-stack monolith.

- **Web application:** Next.js 16 App Router, React, TypeScript
- **Runtime:** long-running Node.js 24 process behind a trusted TLS reverse proxy
- **Database:** PostgreSQL
- **Database access and migrations:** Drizzle ORM / Drizzle Kit
- **Authentication:** Better Auth database sessions, email/password credentials, and phone OTP
- **Validation:** Zod at every external input boundary
- **Payments:** typed payment-provider interface; Toss Payments or an explicitly enabled development/test fake
- **Testing:** Vitest plus real PostgreSQL migration, seed, integrity, and browser flows
- **Deployment shape:** one web service, one PostgreSQL database, one replaceable private-photo storage provider, an external SMS provider, and Toss Payments

This fits the initial human-operated service and keeps authentication, profiles, and review transitions inside transactions in one database. It does not introduce a second authentication system or a separate admin service.

## Module boundaries

```text
Browser
  |
  v
Next.js application
  |- public landing and policy pages
  |- authentication pages and /api/auth/*
  |- member onboarding and dashboard (server-authorized)
  |- private photo API (server-authorized)
  |- operator/admin review area (server-authorized)
  |- operator/admin candidate comparison and proposal area (server-authorized)
  |- member introduction and notification area (participant-authorized)
  |- recipient-bound proposal photo API (server-authorized + expiring signature)
  |- member consent, own payment, and contact area (participant-authorized)
  |- operator/admin connection and payment area (server-authorized)
  |- Toss callback and webhook boundaries (server-verified + idempotent)
  |
  +--> PostgreSQL
  +--> authenticated SMS webhook
  +--> private photo storage adapter
  +--> payment provider adapter
        |- Toss Payments SDK v2 payment window + Core API
        `- explicit development/test fake
```

```text
src/
  app/                  routes, layouts, server actions, route handlers
  components/           reusable presentation components
  config/               validated environment and policy constants
  db/                   database client and Drizzle schemas
  features/
    auth/               auth server, client, validation, SMS, guards
    profile/            lifecycle, revisions, photos, storage, validation
    admin/              privileged review actions
    matching/           eligibility, scoring, snapshots, state machine, repository
    connection/         consent, payment, refund, contact state machines and providers
  proxy.ts              optimistic redirect only; never authorization
```

Route components call feature functions; ownership, transitions, and database logic do not live in React components.

## Authentication flow

1. Registration data is normalized and validated, including a real birth date, age 19+, policy consent, and a 15–128 character password.
2. Better Auth stores the account and a scrypt password hash. Registration does not create a session.
3. A six-digit OTP expires after five minutes, permits three attempts, and is delivered through an authenticated SMS webhook.
4. Successful phone verification creates a database session and an HttpOnly, host-only, SameSite=Lax cookie. Production cookies are Secure.
5. Every protected request verifies the session against PostgreSQL and checks phone verification, account status, and role. The proxy only improves unauthenticated redirect UX.

Phase 2 reuses this exact flow. There is no authentication bypass, second auth implementation, or fixed OTP.

## Authorization model

Roles are `member`, `operator`, and `admin`.

- `member`: own profile, own photos, own status, own pause/resume
- `operator`: profile review, private review reads, member-facing change requests, internal notes, and matching pause
- `admin`: operator permissions plus account suspension

Phase 3 adds:

- `member`: only their own proposal row, own response, own immutable snapshot, and own notifications
- `operator`: candidate pool, bilateral comparison, proposal draft/preview/send/cancel, and operational audit
- `admin`: operator permissions plus explicit-reason repeat/concurrency override and response reset

Phase 4 adds:

- `member`: own proposal-specific contact consent, own immutable payment obligation, and the other participant’s consented mobile only after both verified payments
- `operator`: non-sensitive connection/payment/refund status, internal notes, and escalation
- `admin`: operator permissions plus reason-required connection cancellation, exceptional full refund, and failed-event reconciliation

Authorization is deny-by-default and server-side. Member feature functions take the acting user ID and resolve the profile by that ID rather than trusting an owner ID from the browser. Private photo access permits only the owner or staff. Staff mutations write an audit event in the same transaction.

## Phase 2 profile flow

1. A verified member starts or resumes one `member_profile`.
2. Six validated answer sections are saved into the active draft revision. The sections plus exactly three photos form seven completion steps.
3. The photo route accepts JPEG, PNG, or WebP up to 5 MiB, verifies the byte signature, discards the original filename, and writes a random object key.
4. Submission re-reads the birth date, every section, and active photos inside one database transaction. An under-19 or incomplete profile cannot be submitted.
5. Submission freezes the revision and ordered photo snapshot. `submitted` and `under_review` profiles are not member-editable.
6. A staff decision creates a `profile_review`, updates the lifecycle, and appends an `audit_event` atomically.
7. A change request, rejection, or approved-profile edit creates a new draft revision so previously reviewed content never changes silently.
8. Matching pause retains the profile and records an interval. Resume returns it to `approved`.

Profile states are `draft`, `submitted`, `under_review`, `changes_requested`, `approved`, `rejected`, and `paused`.

## Private photo storage

`PrivatePhotoStorage` exposes only `put`, `get`, and `delete` for opaque keys.

- `local`: mode-restricted files in `.private-storage`; accepted only in development or tests
- `http`: authenticated private storage service; production requires HTTPS and a secret

There is no implicit provider or production fallback. The browser never receives a storage URL or credential. It requests `/api/profile/photos/[id]`; the application verifies the database session and owner/staff role, reads the object, and returns it with `private, no-store` caching. This protected delivery is the Phase 2 equivalent of a short-lived signed URL.

## Data and privacy boundaries

- Authentication, candidate-preview answers, private matching answers, private photos, review messages, and staff notes are separate records.
- Another ordinary member cannot list or select a profile, answer, photo, contact detail, or review record.
- Original photo filenames and public object URLs are never stored.
- Member-facing change requests and internal reasons are separate columns and separate query paths.
- Logs never contain passwords, OTPs, session tokens, cookies, photo bytes, or questionnaire free text.
- Production database, backups, and photo storage require encryption and least-privilege credentials.

## Phase 3 private introduction flow

1. The candidate repository loads only active, phone-verified members with an approved, unpaused profile.
2. `evaluatePairEligibility` applies every hard rule in both directions. Candidate pages are an operator aid, never the enforcement boundary.
3. `calculateCompatibility` produces A→B and B→A preference fit separately and ranks primarily by the lower direction. Weights live in `features/matching/config.ts`.
4. Staff create a draft with separate internal rationale and two validated member-facing reasons.
5. `draft → ready` represents the mandatory two-sided preview checkpoint.
6. Sending locks the proposal and both member profiles, rechecks eligibility, relies on the partial unique participant index for conflicting sends, writes two immutable snapshots, marks both responses pending, and appends audit/outbox data in one transaction.
7. Responses lock the proposal row. One acceptance remains `sent`; two acceptances become `mutually_accepted`; a decline closes anonymously.
8. `mutually_accepted` participants remain reserved. Declined, expired, and cancelled participants return to the pool.

Proposal states are:

```text
draft -> ready -> sent -> mutually_accepted
                    |----> declined
                    |----> expired
draft/ready/sent --------> cancelled
```

`payment_pending_future` is intentionally not a persisted proposal state.
Phase 4 starts a separate connection lifecycle after mutual acceptance, so
payment and refund detail never overloads `introduction_proposal.status`.

## Immutable snapshots and notifications

The send transaction stores one limited snapshot per recipient and ordered references to the approved private photos. Later profile revisions cannot update those rows. Member queries join by the authenticated user’s profile and select only that recipient’s snapshot and response.

Photo bytes remain in private storage. Member pages receive a five-minute, HMAC-signed, recipient-bound application URL; the route validates the live session, signature, expiry, proposal, recipient, and photo reference before returning `private, no-store` bytes.

In-app notification creation and an outbox row are independent of external delivery. External delivery is disabled by default; enabling the flag only queues minimal proposal-ID events for a separately configured future adapter. Proposal transactions never depend on an SMS or email provider.

## Phase 4 payment and connection flow

Phase 4 keeps proposal decisions separate from the financial connection domain.
When a proposal reaches `mutually_accepted`, one connection and two participant
rows are created. No payment obligation exists until both participants record
the exact proposal-specific mobile-sharing consent.

```text
awaiting_contact_consent
  -> awaiting_payments
  -> partially_paid
  -> fully_paid
  -> contact_revealed

awaiting_payments -> payment_expired
partially_paid    -> refund_pending -> refunded
eligible open states --admin cancellation--> cancelled | refund_pending
```

Each participant receives an independent immutable KRW obligation. Payment
initiation locks the connection and obligation, verifies ownership, both active
consents, the deadline, and stored amount, then persists an unpredictable order
and attempt before opening the provider. A browser callback is only an input to
server verification. The provider result must match the stored order, amount,
currency, user, proposal, and unused payment key before the transaction marks
the obligation paid.

The first verified payment produces `partially_paid`; the member sees only their
own result and neutral overall copy. The second produces `fully_paid`.
`getOwnContact` locks the connection, rechecks both paid obligations, both
current consents and the consented phone fingerprint, then returns only the
other participant’s verified mobile. It appends an access record without the
number; the first reveal is protected by both row locking and a partial unique
index.

A participant may withdraw consent before their own payment succeeds. Before
any payment this closes without charge; after exactly one other-side payment it
closes neutrally and starts an automatic full refund. An in-flight processing
attempt temporarily blocks withdrawal so payment confirmation and cancellation
cannot cross.

## Provider and webhook boundary

`PaymentProvider` supports confirm, lookup, and full refund. The production
adapter uses Toss Payments SDK v2 in the browser and the current Core API
confirmation/cancellation endpoints on the server. Credentials and callback
base URLs are typed configuration.

The ordinary Toss payment-status webhook does not provide a generic HMAC
signature. The handler therefore applies request-size limits, stores a minimal
event keyed by Toss transmission ID, deduplicates delivery, and looks the
payment up again with the server secret before changing state. Provider failure
never rolls back an already-committed proposal or consent transaction. Failed
events and refunds remain retryable reconciliation records.

The fake provider supports deterministic success, failure, cancellation,
delayed approval, duplicate-event, refund-success, and refund-failure scenarios.
It requires an explicit flag and refuses production initialization.

## Expiration, refunds, and notifications

The configurable payment deadline begins only when the second contact consent
creates both obligations. `pnpm connections:expire` locks due connections and
is safe to repeat. Zero payments closes without a refund; one payment creates an
idempotent full-refund request, calls the configured provider, and marks the
connection `refunded` only after provider confirmation. Financial records are
never deleted.

Connection notifications use the existing in-app/outbox architecture. Copy is
neutral and never reveals whether the other participant consented, attempted
payment, failed, or missed the deadline. External delivery remains optional and
cannot change the payment state.

## Phase boundary

Phase 4 adds verified one-time participant payments, contact-sharing consent,
full cancellation/refund handling, and an append-only contact-access ledger.

Real-time chat, public/member browsing, swipe UI, subscription billing, stored
payment methods, native applications, and AI payment/refund decisions remain
absent.

## Scaling path

Split only when a measured constraint requires it:

1. Move SMS and notifications to a durable queue.
2. Add automated Toss reconciliation polling and operational alerting.
3. Move future matching calculations to a worker while retaining human approval.
4. Add a read replica for operator analytics.
5. Add Redis only if measured session or rate-limit load justifies it.

## Phase 5 architecture

Phase 5 remains inside the existing Next.js modular monolith and does not
replace Better Auth, PostgreSQL sessions, private storage, proposal snapshots,
or payment state machines.

- `feedback`: schedules 3/7/21-day checkpoints after the second verified
  payment. Member responses are revisioned and private; staff receives only an
  allowlisted operational projection.
- `safety`: owns reports, evidence sanitization/scanning, moderation cases,
  pair blocks, and sanctions. Reports and case events are append-only.
- `support`: separates member-visible messages from `internal_note` records at
  repository query boundaries.
- `lifecycle`: pauses matching immediately on deletion request, creates
  protected asynchronous exports, and performs dry-run-first anonymization.
- `operations`: claims bounded jobs with `FOR UPDATE SKIP LOCKED`, a lock
  timeout, retry backoff, dedupe keys, and a dead-letter state.

Operational jobs are database records, not best-effort timers. The single
`pnpm operations:run` command covers feedback reminders, proposal and payment
expiration, refund reconciliation, notification delivery attempts, sanction
expiry, lifecycle scans, and export generation. External notification and
malware-scanning failures do not mutate the underlying payment, connection, or
report state.

### Phase 5 race and privacy boundaries

- Checkpoint requests have a unique connection/profile/checkpoint key.
- Feedback submissions lock the request row; revisions are insert-only.
- Block pairs have a canonical primary key and are checked by matching
  eligibility on the server.
- Evidence IDs alone are insufficient; access requires session authorization
  and a viewer-bound expiring signature.
- Sanction expiry and reversal restore prior account/profile state only when no
  other active matching-blocking sanction exists.
- Deletion apply rechecks the request under lock and refuses destructive
  processing while an active safety case or financial connection exists.
- Export payload construction allowlists the current member’s data and excludes
  other responses, other feedback, staff notes, passwords, and provider secrets.
## Phase 6: founder configuration and demo operations

Phase 6 keeps the Next.js modular monolith and existing security domains. A
typed product configuration layer separates adjustable founder policy from hard
security invariants. `src/config/env.ts` validates environment boundaries,
`src/config/product.ts` assembles server policy, and
`src/config/product-policy.ts` contains documented matching rules and weights.

The demo domain is not an authentication bypass. `/dev/*` requires an explicit
development flag, loopback PostgreSQL, and an exact approved demo database;
review and analytics readers additionally require the admin role. Demo logins use
ordinary Better Auth credentials and all application authorization still runs.

Phase 6 adds three normalized support tables:

- `founder_review_item` for independent development review notes
- `analytics_event` for an allowlisted, privacy-minimized funnel
- `demo_otp_delivery` for short-lived fictional OTP display using only the phone
  suffix

Product-state tables remain separate from review notes and analytics. Analytics
failure is non-blocking. Operational health reads aggregate counts only and does
not change state.
