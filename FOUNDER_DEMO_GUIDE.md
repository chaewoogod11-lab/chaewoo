# Founder demo guide

This guide is for a local, fictional-data product walkthrough. It does not
approve the product for real members or real payments.

## Start from a known state

```bash
docker compose up -d postgres
docker exec matchmaking-mvp-postgres-1 createdb -U postgres matchmaking_demo
DEMO_RESET_CONFIRMATION=RESET_MATCHMAKING_DEMO pnpm demo:reset
pnpm demo:status
pnpm demo:verify
pnpm dev
```

`createdb` is needed only once. The reset command refuses production,
non-loopback hosts, non-development environments, database-name mismatches, and
missing confirmation. It resets only the approved local demo database.

Open `http://localhost:3000/dev/demo`. Every account uses the fictional `.invalid`
email shown there and the shared development-only password
`Example-only password 2026!`. Buttons use normal Better Auth sign-in; there is
no authentication or role bypass.

## Recommended founder walkthrough

1. Public: inspect `/`, `/signup`, `/privacy`, and `/terms`.
2. New member: use “신규 회원” and confirm profile onboarding begins empty.
3. Draft member: use “작성 중 회원” and confirm partial progress is preserved.
4. Review states: check submitted, changes-requested, under-review, approved,
   paused, and suspended examples.
5. Operator: compare candidates, inspect directional compatibility, preview both
   member snapshots, and inspect proposal history without editing member answers.
6. Members: inspect pending, one-sided accepted, declined, expired, and mutually
   accepted introduction language. Confirm the other response stays private.
7. Payment: inspect consent waiting, awaiting payment, one-side paid, fully paid,
   contact released, expired, refund pending, refunded, and failed refund states.
8. Safety: inspect feedback requests, profile mismatch and no-show reports,
   evidence access, blocks, sanctions, support, export/deletion requests, and
   failed jobs.
9. Admin: inspect `/admin/operations`, payment reconciliation, safety cases,
   lifecycle requests and audit history.
10. Save product observations at `/dev/review`; download Markdown or run
    `pnpm founder-feedback:export`.

## Development OTP and payment

When external OTP delivery is disabled, demo OTP codes appear only in the local
demo center with the phone suffix and expiry. The full phone number is not stored
in the demo delivery table.

Fake payment controls are available only with the explicit fake-provider and demo
flags in development/test. The UI states that no real amount is charged.
Production refuses the fake provider.

## Stop and reset

Stop Next.js with `Ctrl-C`. Re-run the exact reset command to restore deterministic
state. Never point `DATABASE_URL` at a production or shared database.
