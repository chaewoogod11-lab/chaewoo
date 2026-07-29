# Phase 5 Verification

## Scope

Phase 5 adds private post-connection feedback, pair blocking, safety reports
and evidence, moderation cases, sanctions, support requests, deletion and
retention handling, protected data exports, and a database-backed operational
worker. It does not add chat, public browsing, swipes, subscriptions, or native
apps.

## Real PostgreSQL

- Local service: Docker Compose PostgreSQL 17 on `127.0.0.1:5432`.
- Development database: `matchmaking_mvp`.
- Clean verification database: `matchmaking_phase5_verify`.
- Migrations: 0000–0005.
- Seed data: fictional members A–J, operator, admin, feedback checkpoints,
  reports with/without evidence, block, sanction, support request, deletion
  request, export retry, and failed operational job.

## Member routes

- `/feedback`
- `/introductions/[id]/feedback`
- `/introductions/[id]/feedback/conversation`
- `/introductions/[id]/feedback/meeting`
- `/introductions/[id]/feedback/outcome`
- `/introductions/[id]/safety/report`
- `/introductions/[id]/safety/report/[reportId]`
- `/support`
- `/support/new`
- `/support/[id]`
- `/settings/data-export`
- `/settings/delete-account`

Private APIs:

- `/api/safety/reports/[id]/evidence`
- `/api/safety/evidence/[id]`
- `/api/settings/data-export/[id]`

## Staff routes

- `/admin/safety`
- `/admin/safety/cases`
- `/admin/safety/cases/[id]`
- `/admin/safety/reports`
- `/admin/safety/blocked-pairs`
- `/admin/safety/sanctions`
- `/admin/support`
- `/admin/support/[id]`
- `/admin/operations`
- `/admin/data` (admin only)

## Commands

```sh
docker compose up -d postgres
cp .env.example .env.local
# Set development-only secrets and ENABLE_DEV_SEED=true.
pnpm db:migrate
pnpm seed:dev
pnpm operations:run
pnpm data:lifecycle
pnpm test:db:phase5
pnpm check
pnpm build
```

`pnpm data:lifecycle -- --apply` is destructive anonymization and must only be
run after reviewing the dry-run output.

## Verification results

- `pnpm check`: passed; 30 test files passed, 2 database-gated files skipped in
  the ordinary unit run, 135 tests passed.
- `pnpm test:db:phase4`: passed against real PostgreSQL.
- `pnpm test:db:phase5`: passed against real PostgreSQL.
- Clean database migration: passed from 0000 through 0005.
- Clean development seed: passed.
- `pnpm verify:phase4-db`: passed with 6 migrations, 9 connections, 16
  obligations, append-only contact ledger, and zero phone values in the ledger.
- `pnpm db:check`: passed.
- `pnpm db:generate`: reported no schema changes.
- Production build: passed with production-shaped HTTPS, Toss, private-storage,
  and malware-scanner configuration.
- `pnpm audit --prod`: no known vulnerabilities.
- `pnpm operations:run`: passed; retry and lock-safe execution verified.
- `pnpm data:lifecycle`: dry-run passed.
- Isolated lifecycle apply: 2 eligible fictional members anonymized, 1 member
  with an active safety case held; payment/report row counts were preserved.
- Browser verification: member/operator/admin login, feedback ownership,
  feedback revision screen, member report status, reported-member 404, evidence
  viewer binding 404, member-to-admin redirect, operator-to-admin-data redirect,
  safety queue/case detail, block initiator omission, support internal-note
  omission, data export, deletion notice, and an actual report/block/support
  submission all passed.

The first development-style build was intentionally rejected because localhost
URLs are not permitted under production security validation. The final build
used non-secret production-shaped HTTPS values and passed. No Toss sandbox
claim is made because Toss test credentials were not configured.

## Defects found and fixed

- Replaced a raw sanction-expiry date expression that the PostgreSQL driver
  could not safely bind with typed `lte`/`isNotNull` conditions.
- Made repeated deletion requests restore the immediate profile-pause
  invariant, even after a development seed reset.
- Made Phase 4 and Phase 5 database test commands load the ignored local
  environment consistently.
- Added a bounded cleanup for generated `.next` type directories so duplicate
  stale generated route declarations cannot break type checking.

## Known limitations

- External SMS/email delivery remains disabled without an adapter.
- The development evidence scanner is disabled; production should require a
  configured HTTPS scanner.
- Retention periods and all Korean safety/deletion/policy copy require legal and
  privacy review.
- There is no emergency staff bypass for contact release.
