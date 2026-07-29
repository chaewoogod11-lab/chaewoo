# Product change impact guide

Use this before changing a founder-controlled value.

| Change | Existing records | Must retest | Legal/privacy review |
| --- | --- | --- | --- |
| Service name/headline/CTA | No mutation | public pages, metadata, mobile copy | brand review |
| Required photos | Draft/submission validation changes; photo table remains max 3 | upload, reorder, submit, snapshot photo limit | disclosure copy |
| Intro text min/max | New saves/submissions only | draft recovery and submit | none normally |
| Minimum age | New signup and submission eligibility | client and server boundary | Korean eligibility/terms |
| Regions/goals | New inputs and matching | onboarding, hard eligibility, seed | fairness review |
| Snapshot fields/photos | Never rewrite sent snapshots | operator preview, private photo access | privacy approval required |
| Reason minimum | New draft readiness/sends | operator validation and preview | copy review |
| Soft matching weights | Future candidate order only | A-to-B, B-to-A, mutual minimum | fairness/bias review |
| Hard matching rule | Eligibility semantics | all bilateral and concurrency tests | product and fairness approval |
| Fee/deadline/refund ID | New payment obligations only | payment, expiry, refund, copy | Korean legal/tax/payment review |
| Evidence limits/scanner | New uploads | MIME/size/scan/private access | security/privacy review |
| Retention/deletion/export | Lifecycle jobs | dry run/apply, holds, audit retention | Korean privacy/legal review |
| External feature flag | Activates an adapter | fail-closed startup and E2E | security/vendor/legal review |

Never edit migrations 0000–0006 to change policy. Add a forward-only migration
only when persisted structure or constraints change. Never retroactively mutate
sent proposal snapshots, payment amounts, audit events, financial records, or
contact-access ledgers.
