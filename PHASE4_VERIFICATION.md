# Phase 4 verification record

Date: 2026-07-29 (Asia/Seoul)

## Real PostgreSQL gate

- Docker Desktop was available.
- The repository PostgreSQL 17 Compose service was started on
  `127.0.0.1:5432`.
- No production host or credential was used.
- Migrations 0000 through 0004 applied to a new, isolated local database named
  `matchmaking_phase4_verify`.
- The opt-in fictional development seed completed against that clean database.
- `pnpm verify:phase4-db` confirmed five migration records, all eight Phase 4
  tables, bilateral obligations, fully-paid contact authorization, unique
  provider payment keys, the append-only ledger trigger, and zero full phone
  values in the ledger.

## Phase 1–3 regression result

The existing real-database flow was verified before payment implementation:

1. Member, operator, and admin authentication
2. Profile onboarding, submission, review, approval, and revision history
3. Owner/staff-only private photo delivery and member IDOR denial
4. Candidate pool, bilateral eligibility, comparison, proposal draft, preview,
   and send
5. Member A acceptance while Member B’s response remained private
6. Member B acceptance and transactional `mutually_accepted`
7. Staff cancellation and repeat-safe proposal expiration
8. Proposal lifecycle audit records

Regression defects found and fixed:

- Staff visits to `/dashboard` could create a member profile. Role-specific
  home routing and member-only repository/action guards now prevent it.
- Development seed `currentInterest` text did not satisfy the Phase 2 minimum
  length. Every fictional profile now uses valid text.
- Before client hydration, auth forms could fall back to GET and place
  credentials in the URL. Login and signup forms now explicitly use POST.
- Next.js development resources from `127.0.0.1` were blocked, preventing
  client hydration during local browser verification. Development origins are
  now explicitly limited to localhost and 127.0.0.1.

## Phase 4 browser and database flows

Successful connection, using a real PostgreSQL-backed proposal:

1. Member A and Member B each saw an unchecked, masked-mobile consent screen.
2. The second consent created two immutable ₩5,000 obligations and a 48-hour
   deadline.
3. Member B completed the fake provider’s server-confirmed payment.
4. Member B saw only their own completion and neutral overall status.
5. Direct contact access before Member A paid returned not found.
6. Member A completed their independent payment.
7. The connection became `fully_paid`, then `contact_revealed` on first access.
8. Member A received only Member B’s consented verified mobile.
9. The database contained two paid obligations, one first-reveal record, repeat
   access records, and the full consent/payment/contact audit lifecycle.

Expiration/refund, using the isolated verification database:

- An unpaid due connection became `payment_expired`; both obligations became
  cancelled.
- A one-side-paid due connection entered refund handling; the fake provider
  confirmed a full ₩5,000 refund and the connection became `refunded`.
- A second execution changed zero records, confirming idempotency.
- Neutral notifications and system audit records were created.

Additional failure and race coverage:

- Provider failure left the obligation safely payable; the retry succeeded.
- Two concurrent duplicate fake provider events produced one processed
  `payment_event`, one successful attempt, and one payment transition.
- A deterministic delayed approval remained `confirming` after the first
  delivery and became paid only on the second delivery.
- Two concurrent payment confirmations produced one paid obligation per
  participant.
- Two concurrent contact reads produced exactly one `first_reveal` and one
  `repeat_access`.
- An unpaid participant withdrew contact consent after the other participant
  paid; the connection closed neutrally and a full `consent_withdrawal` refund
  completed.

## Toss implementation reviewed

- Browser: `@tosspayments/tosspayments-sdk` 2.7.1, payment-window SDK v2
- Approval: Toss Core API `POST /v1/payments/confirm`
- Refund/cancellation: `POST /v1/payments/{paymentKey}/cancel` with an
  idempotency key and full-cancellation response verification
- Webhook: unique Toss transmission ID, minimal event storage, and a
  server-secret payment lookup before state mutation

Official references:

- <https://docs.tosspayments.com/guides/v2/payment-window/integration>
- <https://docs.tosspayments.com/reference>
- <https://docs.tosspayments.com/reference/using-api/webhook-events>
- <https://docs.tosspayments.com/sdk/v2/js>

No Toss sandbox credential was configured, so no Toss sandbox E2E is claimed.
The tested end-to-end provider was the explicit development-only fake provider.

## Commands

```sh
docker compose up -d postgres
cp .env.example .env.local
pnpm install
pnpm db:migrate
NODE_ENV=development ENABLE_DEV_SEED=true pnpm seed:dev
pnpm check
pnpm db:check
pnpm build
pnpm audit --prod
pnpm verify:phase4-db
pnpm test:db:phase4
pnpm connections:expire
pnpm dev
```

## Final quality results

This section is updated after the final full regression run:

- lint: passed
- type checking: passed
- automated tests: 118 passed; the opt-in DB test is skipped by the default run
- real PostgreSQL concurrency/privacy test: 1 passed
- production build: passed
- production dependency audit: no known vulnerabilities
- schema drift: passed; a second migration generation reported no schema changes
- clean migration and seed: passed
- real PostgreSQL integrity check: passed after the concurrency run
- database-backed browser E2E: success, failure/retry, delayed, duplicate,
  consent-withdrawal/refund, and pre-payment contact denial passed
- production route smoke: `/` returned 200; unauthenticated member/admin routes
  returned 307 to login; an unsigned/malformed enabled Toss webhook returned 400
- Toss sandbox smoke test: not run; test credentials unavailable

## Known limitations and release blockers

- Draft Korean legal text is not approved for production.
- Real Toss client/secret credentials, HTTPS callback hosting, and webhook
  registration are external deployment requirements.
- No external SMS/email connection notification adapter is enabled.
- Reconciliation is an admin queue and idempotent command/API workflow; there
  is no separate background worker or pager integration.
- Phase 4 intentionally omits chat, member browsing, swipe UI, subscriptions,
  stored payment methods, native apps, and partial refunds.
