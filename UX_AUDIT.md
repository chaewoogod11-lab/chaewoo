# UX and accessibility audit

## Editorial redesign baseline — 2026-08-01

The pre-redesign repository was verified before presentation changes:

- Next.js 16 App Router with React 19 and a single centralized global stylesheet.
- Server components call existing role guards and repositories directly; forms
  retain server actions, field names, and validation paths.
- Public, authentication, seven-step onboarding, member status, introduction,
  consent, payment, contact, feedback, support, safety, lifecycle, operator,
  admin, and development-only routes were inventoried.
- Existing presentation already had warm neutral colors, visible labels, skip
  navigation, reduced-motion handling, and mobile fallbacks.
- Repeated cards, similar-weight dashboard panels, a short feature-grid landing
  narrative, limited typographic hierarchy, and a visually undifferentiated
  operator shell were the main design issues.
- `pnpm check`, `pnpm db:check`, and the Phase 5 database test passed before the
  redesign. The Phase 4 database test reached PostgreSQL but its fixed-date seed
  obligation had expired, producing `PAYMENT_NOT_AVAILABLE`. The test fixture now
  refreshes only its isolated payment deadline before exercising concurrency, so
  the deterministic seed and application policy remain unchanged over time.

The redesign remains presentation-only. It does not change authentication,
database schema, migrations, API contracts, server actions, permissions,
payment/refund logic, matching decisions, contact release, notifications,
safety operations, data lifecycle, queues, or audit behavior.

## Phase 6 baseline

Audit date: 2026-07-29. Scope: public, member, operator/admin and development
review surfaces.

## Implemented

- Added a keyboard skip link and visible `:focus-visible` treatment.
- Kept native labels, fieldsets, buttons, progress and status text.
- Added calm Korean 404 and error recovery pages without leaking raw errors.
- Added 44px-class minimum interactive targets on compact layouts.
- Added narrow-screen layouts for 360, 390 and 430 CSS-pixel viewports.
- Added wrapping/overflow protection for long Korean copy, identifiers, tables
  and command blocks.
- Added reduced-motion behavior.
- Added clear non-production environment and fake-payment indicators.
- Kept member-facing state text neutral and hid the other participant's detailed
  response/payment state.
- Kept admin tables horizontally scrollable rather than clipping columns.

## Manual checks required before pilot

- Screen-reader walkthrough on VoiceOver/Safari for every form and modal-free
  state transition.
- Korean text enlargement at 200% on real iOS/Android devices.
- Contrast review with final brand palette.
- Real storage/scanner failure UX.
- Toss test-mode redirect/cancel/failure UX with actual test credentials.
- Korean legal review of consent, payment, cancellation, refund, safety and
  retention copy.

The browser verification evidence and known limitations are recorded in
`PHASE6_VERIFICATION.md`.
