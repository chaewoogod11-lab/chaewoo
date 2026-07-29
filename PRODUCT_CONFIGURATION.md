# Product configuration

Phase 6 centralizes founder-adjustable product policy in `src/config/product.ts`.
Environment parsing and fail-closed validation live in `src/config/env.ts`;
typed, non-secret matching policy lives in `src/config/product-policy.ts`.

## Editable values

| Area | Environment values | Runtime effect | Historical effect |
| --- | --- | --- | --- |
| Brand | `PRODUCT_SERVICE_NAME`, `PRODUCT_MAIN_HEADLINE`, `PRODUCT_SUPPORTING_HEADLINE`, `PRODUCT_PRIMARY_CTA` | New page renders and metadata | None |
| Commercial copy | `PRODUCT_FEE_DISPLAY_TEXT`, `PRODUCT_SUPPORT_CONTACT`, `PRODUCT_SHOW_LEGAL_REVIEW_WARNING` | UI copy only | Does not change stored obligations |
| Profile | `PROFILE_REQUIRED_PHOTO_COUNT`, introduction min/max, minimum age, regions, goals, display flags | New validation and disclosure | Sent snapshots do not change |
| Introduction | expiration, reason minimum, snapshot photo count | New drafts/sends | Sent proposals remain immutable |
| Matching | minimum candidate score, shared-interest weight | Operator candidate ranking | Existing proposals are unchanged |
| Payment | fee, deadline, refund-policy identifier | New obligations only | Amount, currency, description and deadline remain immutable |
| Operations | feedback hours, evidence limits, retention, worker batch | Future jobs and requests | Existing financial/audit records are retained |

Matching hard rules, directional A-to-B/B-to-A evaluation, the mutual-minimum
ranking signal, one-active-proposal constraint, bilateral privacy, fully-paid
contact release, role boundaries and append-only ledgers are not mutable founder
toggles.

## Feature gates

All external or legally sensitive capabilities default to disabled:

- external phone OTP delivery
- Toss Payments
- external notifications
- production evidence scanning/upload
- data export
- account deletion
- founder demo mode

Disabled features fail closed at the server action and show an honest status in
the UI. Demo mode additionally requires `APP_ENV=development`,
non-production `NODE_ENV`, a loopback PostgreSQL host, and an exact approved
database name matching `matchmaking_demo*`.

## Safe change procedure

1. Edit `.env.local` only; never commit it.
2. Run `pnpm check`.
3. Run `pnpm db:check`.
4. Run `pnpm demo:reset` with the exact confirmation when seed state depends on
   the changed policy.
5. Walk through the affected role and state from `/dev/demo`.
6. Record observations in `/dev/review`.
7. Review `CHANGE_IMPACT_GUIDE.md` before changing fees, disclosure fields,
   retention, or hard matching rules.

Korean legal review is required before enabling real payments, external
notifications, production evidence handling, export, or deletion.
