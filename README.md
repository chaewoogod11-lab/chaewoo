# Matchmaking MVP

[`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) is the source of truth.

Phase 1 provides secure authentication. Phase 2 adds private profile onboarding and review. Phase 3 adds operator-curated candidate comparison and immutable, private bilateral introductions. Phase 4 adds proposal-specific contact consent, separate participant payments, automatic refund handling, and contact release only after both payments are verified. Member browsing, chat, subscriptions, and swipe UI remain absent.

## Visual system

The interface uses an editorial, privacy-first design system built around warm
neutral surfaces, restrained crimson actions, strong Korean typography, thin
rules, generous spacing, and art-directed product demonstrations. Marketing,
member, and operator surfaces share the same tokens while keeping different
information densities. See [`DESIGN.md`](./DESIGN.md) for tokens, component
rules, responsive behavior, accessibility requirements, image direction, and
prohibited patterns.

To review the redesign locally:

```sh
pnpm dev
```

Open `http://localhost:3000`. Use `/dev/demo` only with the documented approved
local demo database and development flags.

## Local setup

1. Install Node.js 24 and pnpm.
2. Copy `.env.example` to `.env.local` and replace every placeholder secret.
3. Start a development-only PostgreSQL database.
4. Run `pnpm install`.
5. Run migrations and the opt-in fictional seed.
6. Run the application.

Exact Docker workflow:

```sh
docker compose up -d postgres
cp .env.example .env.local
pnpm install
pnpm db:migrate
NODE_ENV=development ENABLE_DEV_SEED=true pnpm seed:dev
pnpm verify:phase4-db
pnpm test:db:phase4
pnpm dev
```

If PostgreSQL is already installed locally, create a database named `matchmaking_mvp`, keep the `.env.local` `DATABASE_URL`, then run the same migration, seed, and development commands without Docker.

The phone flow requires an authenticated SMS webhook. There is no console or fixed-code fallback.

Development uses `PROFILE_STORAGE_DRIVER=local`; this mode is refused in production. Production must configure the authenticated HTTPS storage adapter.

For local payment testing, keep both `PAYMENT_PROVIDER=fake` and
`PAYMENT_FAKE_PROVIDER_ENABLED=true`. The fake provider refuses to initialize in
production. To use Toss test mode, set `PAYMENT_PROVIDER=toss`, provide Toss test
client/secret keys, use an HTTPS callback base URL when required by the test
environment, and leave real production keys out of local files.

## Development-only fictional accounts

After migrations, explicitly opt in:

```sh
NODE_ENV=development ENABLE_DEV_SEED=true pnpm seed:dev
```

The command refuses non-local database hosts. It creates `.invalid` emails and deliberately non-dialable `+82 00` numbers:

- Member A: `member-a@example.invalid`
- Member B: `member-b@example.invalid`
- operator: `operator@example.invalid`
- admin: `admin@example.invalid`
- shared development password: `Example-only password 2026!`

The seed never creates an OTP, bypass, or production credential.

It also creates approved, hard-condition-conflicting, paused, pending,
one-side-accepted, declined, expired, and mutually accepted fictional examples.
Phase 4 examples cover awaiting consent, awaiting payment, one-side paid, fully
paid, contact revealed, unpaid expiry, refund pending, refunded, and failed
refund reconciliation. Three private placeholder photos per profile are written
under the configured local private-storage directory.

## Phase 3 maintenance

Proposal expiry defaults to 72 hours. The app safely evaluates expiry on reads, and this idempotent local/scheduled command also emits nearing-expiry and closed in-app notifications:

```sh
pnpm proposals:expire
```

External notification delivery is disabled unless `PROPOSAL_EXTERNAL_NOTIFICATIONS_ENABLED=true`. No external adapter is bundled in Phase 3.

## Phase 4 payment maintenance

The default local introduction fee is ₩5,000 per participant and the payment
window is 48 hours. Both values are typed environment configuration; each
created obligation stores an immutable amount, currency, product description,
participant, proposal, and deadline snapshot.

Run connection expiry repeatedly and safely:

```sh
pnpm connections:expire
```

The command closes unpaid connections, begins a full refund when exactly one
participant paid, writes neutral notifications, and is idempotent. Failed
refunds remain in the admin reconciliation queue.

Run the real-database Phase 4 integrity check:

```sh
pnpm verify:phase4-db
```

Toss integration uses `@tosspayments/tosspayments-sdk` 2.7.1 for the v2 payment
window and the Toss Core API `POST /v1/payments/confirm` for server approval.
The redirect never marks a payment paid. Toss status webhooks are deduplicated
by transmission ID and reconciled by a server-side provider lookup before any
state change.

The payment, cancellation, refund, consent, and contact-use language in this
repository is a draft. Korean legal review is required before accepting real
payments.

## Quality commands

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm test:db:phase4` (requires the seeded local PostgreSQL configuration)
- `pnpm check`
- `pnpm build`
- `pnpm audit --prod`
- `pnpm db:check`
- `pnpm verify:phase4-db`

See [`ARCHITECTURE.md`](./ARCHITECTURE.md), [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md), and [`SECURITY.md`](./SECURITY.md) for the enforced boundaries.

## Phase 5: feedback, safety, support, and data governance

Phase 5 adds three private feedback checkpoints after a connection completes,
member-initiated pair blocking, structured safety reports, protected image/PDF
evidence, a staff moderation queue, admin-only sanctions, member support
requests, protected JSON data exports, and an explicit deletion/retention
lifecycle.

Feedback is never shown to the other participant. A reported member cannot read
the report, evidence, or reporter identity through member routes. Operators can
triage assigned/unassigned cases; only admins can apply or reverse account
sanctions. Evidence remains in private storage and is delivered through
viewer-bound, short-lived authorization.

Run the bounded, idempotent operational worker:

```sh
pnpm operations:run
```

Preview deletion and retention work without changing data:

```sh
pnpm data:lifecycle
```

Apply eligible anonymization only after reviewing the dry run:

```sh
pnpm data:lifecycle -- --apply
```

Production apply additionally requires
`DATA_LIFECYCLE_APPLY_CONFIRMATION=I_UNDERSTAND_THIS_ANONYMIZES_DATA`.
Financial, refund, contact-access, safety, and audit records are retained rather
than erased when protected by policy.

Phase 5 database verification:

```sh
pnpm db:migrate
pnpm seed:dev
pnpm test:db:phase5
```

See [`PHASE5_VERIFICATION.md`](./PHASE5_VERIFICATION.md) for routes, security
boundaries, and verified results.

The Phase 4 payment/refund text and Phase 5 safety, deletion, evidence, support,
and retention text are implementation drafts. Korean counsel must review them
before real payments or a public launch.
## Founder demo (Phase 6)

Phase 6 adds centralized typed product configuration, an isolated fictional-data
demo workflow, founder review notes, privacy-minimized funnel analytics, and
operations health summaries without weakening Phases 1–5.

```bash
docker compose up -d postgres
# First run only:
docker exec matchmaking-mvp-postgres-1 createdb -U postgres matchmaking_demo
cp .env.example .env.local
# Configure .env.local for matchmaking_demo and explicit development demo flags.
DEMO_RESET_CONFIRMATION=RESET_MATCHMAKING_DEMO pnpm demo:reset
pnpm demo:status
pnpm demo:verify
pnpm dev
```

Open `http://localhost:3000/dev/demo`. See
`FOUNDER_DEMO_GUIDE.md`, `PRODUCT_CONFIGURATION.md`, and
`PHASE6_VERIFICATION.md`. `.env.local`, private storage, generated founder
feedback, exports, evidence and PostgreSQL data directories are ignored.

Useful checks:

```bash
pnpm check
pnpm db:check
pnpm test:db:phase4
pnpm test:db:phase5
pnpm operations:run
pnpm founder-feedback:export
pnpm build
```
