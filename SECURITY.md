# Security Requirements

These requirements are release blockers.

## Authentication

- Passwords are 15–128 characters and hashed by Better Auth's memory-hard scrypt implementation.
- Registration never creates a session. A verified Korean mobile OTP is required.
- OTPs are six digits, expire after five minutes, permit at most three attempts, and are never logged.
- Auth endpoints use database-backed rate limits.
- Session tokens are opaque, server-side, and sent only in HttpOnly, host-only cookies.
- Cookies are `Secure` in production and `SameSite=Lax`.
- Logout invalidates the server session.
- Suspended and deleted accounts cannot create or use protected sessions.

Phases 2–4 do not alter, wrap, bypass, or duplicate this system.

## Request security

- Better Auth origin and CSRF checks remain enabled.
- Production trusted origins are an explicit HTTPS allowlist.
- State-changing boundaries accept validated structured input.
- Protected pages and mutations verify the database session and authorization on the server.
- The proxy performs only an optimistic cookie-presence redirect.
- Security headers retain a per-request nonce CSP, production HSTS, frame denial, MIME-sniff prevention, restrictive permissions policy, and strict referrer policy.

## Profile ownership and revisions

- Members cannot list or search other members.
- Member repository functions resolve the profile using the authenticated actor ID. They do not trust a browser-supplied owner ID.
- Submission revalidates age, all six sections, and exactly three active photos in one transaction.
- Submitted and under-review revisions are immutable.
- Change requests, rejected-profile edits, and approved-profile edits create a new draft revision and require another review.
- Staff cannot rewrite member answers. Staff can only record decisions, guidance, private notes, pause, and admin-only suspension.

## Private photos

- Uploads accept only JPEG, PNG, or WebP up to 5 MiB.
- The declared MIME type must match the byte signature.
- Original filenames are discarded; storage keys are random UUIDs.
- Storage URLs and credentials are never sent to the browser.
- The authenticated photo endpoint authorizes only the owner, operator, or admin and returns `Cache-Control: private, no-store`.
- Delete and reorder operations verify ownership and editable lifecycle state.
- Local storage is development/test-only. Production rejects it, missing provider configuration, and plaintext HTTP storage.
- Submitted photo snapshots remain stable for review history.

## Staff authorization and audit

- Admin routes require `operator` or `admin` on the server.
- Account suspension additionally requires `admin`.
- Approval, change request, rejection, review start, staff pause, staff notes, and suspension write audit metadata in the same transaction as the privileged change.
- Member-facing review messages and staff-only internal reasons are separate. Member queries never select internal reasons or admin notes.
- Audit metadata contains identifiers and state changes, not full answers or photo content.

## Private proposal authorization

- `/admin/matching/**` requires `operator` or `admin` on the server. Normal members cannot access the candidate pool, comparison data, internal scores, notes, or proposal administration.
- Member proposal queries start from the authenticated user ID, resolve that user’s member profile, and join only that participant and recipient snapshot. They never select the other participant’s response.
- Proposal IDs are non-sequential UUIDs, but secrecy of the ID is not authorization. A valid unowned ID returns not found.
- Draft and ready proposals are staff-only. Members can respond only to `sent`, unexpired proposals to which they belong, and only while their own response is pending.
- Member-facing reasons reject phone numbers, email, links, social handles, internal/admin wording, score/percentage language, short generic copy, and fewer than three concrete sentences.
- Snapshot creation uses only a fixed allowlist from an approved revision. The payload is cloned and immutable after send.
- Member photo URLs are HMAC-signed for the authenticated recipient and expire after a short configured TTL. The delivery route rechecks the session, recipient/photo database relationship, and signature, and returns `private, no-store`.
- React member routes are server components. Internal compatibility, staff notes, both-party responses, full profiles, and authentication identifiers are never serialized into client state or page source.

## Proposal concurrency and privacy

- Sending locks the proposal and both profiles, revalidates the full bilateral hard-condition policy, and creates active participant reservations transactionally.
- A partial unique database index rejects two ordinary active sends for one member even during a race. Admin overrides require a 10-character reason, a privileged server role, an explicit database flag, and an audit record.
- Member responses lock the proposal row so near-simultaneous decisions cannot produce inconsistent status.
- A decline, expiration, or staff cancellation releases both members and uses neutral member copy. The system never reveals who declined or who has not responded.
- Mutually accepted participants remain reserved and no contact information is disclosed.
- Expiry processing checks the prior status before updating, uses dedupe keys for notifications, and is safe to run repeatedly.
- External delivery is outbox-based and disabled by default. SMS/email failure cannot change a proposal transaction, and notification bodies contain no proposal details.

## Payment authorization and verification

- A payment connection can be created only for a `mutually_accepted` proposal.
- Each participant has a separate immutable KRW obligation. Member actions
  resolve it from the authenticated user and proposal; browser-supplied user,
  participant, and amount values are never authoritative.
- Payment initiation locks the connection and obligation, verifies two active
  proposal-specific contact consents, the stored deadline and amount, and writes
  the attempt before opening Toss or the fake development provider.
- Browser success redirects cannot mark an obligation paid. The server confirms
  or looks up the provider payment and compares payment key, order ID, amount,
  currency, proposal ownership, deadline, and state.
- Provider payment keys, order IDs, callback confirmations, and webhook
  transmission IDs have database uniqueness/idempotency protection.
- Payment and expiry paths lock the connection so simultaneous confirmation and
  expiry cannot reveal contact during cancellation or refund.
- The fake provider requires both a non-production environment and an explicit
  enable flag. Production configuration rejects fake payments, plaintext
  callback URLs, local photo storage, missing Toss credentials, and unverified
  callbacks.
- Toss secret keys and provider errors remain server-only. The CSP permits only
  the narrowly required Toss HTTPS frame/connect origins; existing nonce,
  trusted-origin, CSRF, and frame protections remain otherwise unchanged.

## Webhooks and refunds

- The ordinary Toss payment-status webhook is not treated as authenticated
  payment proof. Requests are size-bounded, stored minimally under a unique
  transmission ID, then re-queried through the Toss server API before state
  mutation.
- Duplicate delivery returns success without duplicate financial side effects.
  Out-of-order or mismatched events fail closed and remain visible for admin
  reconciliation.
- Refunds are full, idempotent provider operations. The database records
  requested, processing, completed, and failed states and never deletes or
  overwrites the original payment history.
- One-side-paid expiry and eligible staff cancellation create controlled system
  refunds. Only an admin can request an exceptional refund, with a meaningful
  reason and audit event. Operators cannot manually mark a payment paid or
  issue an exceptional refund.

## Contact consent and release

- General terms acceptance is not contact consent. Each participant must
  affirm the exact proposal-specific consent text; the unchecked control,
  version, timestamp, contact method, and keyed value fingerprint are recorded.
- Consent can be withdrawn only before payment begins. A changed verified phone
  value invalidates the old consent fingerprint and blocks release.
- Member payloads expose only the current member’s consent and payment status.
  They never select or serialize the other participant’s obligation, provider
  result, consent timing, or failure.
- Contact access requires both active consents, two server-verified paid
  obligations, an eligible connection state, current participant ownership, and
  a matching consented phone fingerprint.
- The verified number is returned only on the authorized contact route. It is
  never placed in a URL, notification, page metadata, analytics event, ordinary
  log, audit metadata, or ledger.
- The contact ledger is append-only at the database layer. Connection-row
  locking plus a partial unique first-reveal index guarantees one first reveal
  per viewer; later accesses are separate repeat records without the number.

## Data handling

- Secrets live only in deployment secret management or ignored local environment files.
- Logs must redact email, phone, tokens, cookies, OTPs, passwords, image data, and questionnaire free text.
- Production PostgreSQL, backups, and photo storage require encryption and least-privilege credentials.
- Account deletion and retention require Korean legal and privacy review before launch.
- Development seeds use `.invalid` emails and deliberately non-dialable numbers, are opt-in, and refuse non-local databases.
- Card data is never collected or stored by this application. Financial records
  retain only provider references and reconciliation fields.

## Deployment checklist

- Generate at least 32 random bytes for `BETTER_AUTH_SECRET`.
- Use HTTPS for the application, SMS webhook, and private storage endpoint.
- Remove localhost from production trusted origins.
- Configure the authenticated SMS and private-photo providers.
- Set `PROFILE_STORAGE_DRIVER=http`; never enable local storage in production.
- Set `PAYMENT_PROVIDER=toss`, an HTTPS `PAYMENT_PUBLIC_BASE_URL`, and Toss
  client/secret credentials from deployment secret management.
- Confirm `PAYMENT_FAKE_PROVIDER_ENABLED=false` and test that the application
  fails closed when Toss secrets are missing.
- Configure Toss webhook delivery and monitor failed payment/refund
  reconciliation queues.
- Apply migrations with a dedicated migration role.
- Run `pnpm check`, `pnpm build`, `pnpm audit --prod`, `pnpm db:check`, and
  `pnpm verify:phase4-db`.
- Test real-proxy rate limits, session revocation, OTP exhaustion,
  suspended-account denial, photo/payment/contact IDOR denial, duplicate Toss
  delivery, expiry/refund races, and backup restoration.
- Complete Korean legal review of payment, cancellation, refund, contact
  consent, privacy, and dispute language before accepting real payments.

Chat, member browsing, subscriptions, stored payment methods, and AI final
matching remain out of scope.

## Phase 5 feedback and retaliation prevention

- Feedback requests and revisions are fetched by `user_id`; knowing a UUID is
  insufficient.
- The other participant never receives feedback state, answers, or revision
  history.
- Staff feedback queries use an explicit allowlist and omit safety reports and
  unrestricted private answers.
- Pair blocks affect future server-side eligibility but operator summaries do
  not reveal the blocking participant.

## Phase 5 safety evidence and moderation

- Allowed formats are JPEG, PNG, and PDF, verified by file signatures.
- JPEG APP metadata/comments and PNG textual/EXIF/time chunks are removed.
- Count, per-file, and per-report total limits are enforced server-side.
- Production can require an HTTPS malware scanner and fails closed when it is
  missing.
- Evidence uses randomized private storage keys. Delivery requires an
  authorized session and short-lived HMAC bound to viewer and evidence ID.
- Operators triage assigned/unassigned cases. Admin authorization is required
  for sanctions, reversal, and urgent-case resolution.
- Suspension deletes database sessions. Sanctions never change financial state
  or release contact details.

## Phase 5 support, deletion, export, and jobs

- Member support reads filter by owner and exclude `internal_note`.
- Deletion immediately pauses matching. Active payment/refund cases are
  escalated, not silently deleted.
- Lifecycle processing is dry-run by default and rechecks the request under a
  database lock.
- Active safety cases and financial connections create retention holds.
  Financial, safety, contact-access, and audit history is not erased by the
  generic deletion path.
- Exports are asynchronous private objects. Download requires the owner session
  plus a viewer-bound expiring token and uses `private, no-store`.
- Export payloads omit passwords, tokens, provider secrets, other responses,
  other feedback, and internal notes.
- Jobs use row locks with `SKIP LOCKED`, stale-lock recovery, bounded backoff,
  unique dedupe keys, and dead-letter status. Failure fields contain normalized
  codes, not provider payloads or secrets.
## Phase 6 demo and configuration boundaries

- Demo mode fails closed unless `APP_ENV=development`, `NODE_ENV` is
  non-production, PostgreSQL uses a loopback host, and the actual database name
  exactly matches an approved `matchmaking_demo*` value.
- `demo:reset` additionally requires a database-specific confirmation and never
  accepts production, staging, remote or name-mismatched targets.
- `/dev/demo`, `/dev/review`, `/dev/analytics` and development OTP/fake-payment
  controls return unavailable outside the safe demo boundary. Review/export and
  analytics readers require an authenticated admin.
- Demo login uses normal Better Auth and database-backed sessions. There is no
  impersonation endpoint or role bypass.
- External OTP, Toss, external notifications, production evidence processing,
  export, deletion and evidence upload are explicit feature gates that fail
  closed.
- The fake payment provider is forbidden in production and requires explicit
  development/test enablement.
- Analytics accepts only an event/property allowlist and rejects contact
  information, names, free text, answers, photos, evidence, report descriptions,
  URLs and secrets.
- Founder review notes are a development aid and are stored separately from
  member product state.
- Non-production environment badges and fake-payment wording prevent accidental
  confusion with real service behavior.
