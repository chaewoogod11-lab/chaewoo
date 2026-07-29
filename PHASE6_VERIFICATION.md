# Phase 6 verification

Verification date: 2026-07-29.

## Scope

Phase 6 adds typed product configuration, feature gates, a safe founder demo,
deterministic fictional state, founder review notes/Markdown export,
privacy-minimized analytics, operational health summaries, error recovery,
mobile/accessibility hardening and documentation.

It does not add public browsing, swipe UI, chat, subscriptions, production
credentials, production data or an authorization bypass.

## Database

- PostgreSQL 17 Docker service: `matchmaking-mvp-postgres-1`
- Host boundary: `127.0.0.1:5432`
- Database: `matchmaking_demo`
- Migrations applied cleanly: 0000 through 0006
- Development seed: passed
- `pnpm demo:verify`: passed with 11 walkthrough accounts, all required profile,
  proposal and connection state groups, safety reports and operational jobs

## Automated verification

Final results:

- `pnpm check`: passed; 34 test files passed, 2 DB-gated files skipped in
  the unit run; 150 tests passed and 2 skipped
- `pnpm db:check`: passed
- clean `matchmaking_phase6_release` migration 0000–0006 and seed: passed
- `pnpm test:db:phase4`: passed against the clean real PostgreSQL DB
- `pnpm test:db:phase5`: passed against the same clean real PostgreSQL DB
- `pnpm build`: passed with production-shaped HTTPS/Toss/private-storage
  configuration and demo mode disabled
- `pnpm audit --prod`: no known vulnerabilities
- `pnpm proposals:expire` and `pnpm connections:expire`: passed
- `pnpm operations:run` twice: first processed the seeded queue; second had no
  duplicate side effects
- repeated `demo:reset`: passed after the migration-journal fix
- reset without confirmation: refused; the database remained unchanged

## Browser walkthrough

The database-backed local app was exercised in the in-app browser:

- 360px landing: no horizontal overflow; CTA and environment copy visible
- 390px signup: no horizontal overflow; all form controls had accessible labels
- 430px demo center: no horizontal overflow; all 11 normal-login buttons and
  fictional scenario cards were visible
- member login used Better Auth; `/admin` redirected back to the member dashboard
- one-side-paid connection exposed only the current member's paid state and a
  neutral overall waiting message
- contact was absent before completion and visible on the seeded fully-paid
  connection; access wrote the existing security ledger path
- operator login opened matching status/candidate tools; `/dev/review` redirected
  the operator to `/admin`
- admin login opened founder review, analytics and aggregate operations health
- a founder note was saved and exported to the ignored generated Markdown file
- a landing CTA event appeared with only allowlisted method/placement properties
- production-shaped `/dev/demo` rendered the Korean not-found page; the production
  home contained no demo link or non-production badge
- browser warning/error log for the final production page was empty

## Safety assertions

- reset is refused without exact confirmation
- reset is refused for remote, production/staging, non-demo and name-mismatched DBs
- demo route code is gated outside development
- fake payment is explicit and cannot initialize in production
- external/legal-sensitive features default disabled and fail closed
- generated feedback and private/runtime storage are ignored
- analytics rejects direct identifiers and sensitive/free-text properties
- product configuration does not rewrite historical snapshots or obligations

## Known limitations before pilot

- Toss test and production credentials are not configured; no Toss sandbox flow
  is claimed.
- SMS, external notifications, HTTP private storage and malware scanner adapters
  require external infrastructure.
- Korean payment/refund/consent/privacy/safety/retention copy needs legal review.
- VoiceOver, physical Android/iOS devices, production monitoring and backup/restore
  drills remain external readiness tasks.

## Regression note

The first Phase 4 DB regression invocation inherited
`NODE_ENV=development` from `.env.local`, so the newly hardened fake-provider
guard correctly refused initialization. No payment state was written. The DB test
scripts now set `NODE_ENV=test` explicitly; the same real-PostgreSQL test then
passed. This was a test-runner environment defect, not a payment-verification
bypass.

The first repeat-reset implementation dropped the application `public` schema
but left Drizzle's migration journal schema intact. Drizzle therefore had no
migrations left to apply while application tables were absent; seed and
operations commands failed closed with missing-relation errors. The reset now
drops both `public` and the local demo database's `drizzle` schema after the same
strict target checks. A repeat reset, seed and verification run is required in
the final evidence.
