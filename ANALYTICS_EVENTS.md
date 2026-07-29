# Analytics events

Phase 6 stores a small allowlisted product funnel in PostgreSQL. This is not a
session-replay, advertising, or behavior-profiling system.

| Event | Meaning |
| --- | --- |
| `landing_cta_selected` | Public registration CTA selected |
| `signup_started`, `signup_completed` | Registration attempt milestones |
| `onboarding_step_completed`, `profile_submitted`, `profile_approved` | Profile funnel |
| `introduction_viewed`, `introduction_accepted`, `introduction_declined` | Current member's proposal action |
| `contact_consent_completed`, `payment_initiated`, `own_payment_verified` | Current member's connection action |
| `connection_completed` | Both server-verified payments completed |
| `feedback_submitted` | A feedback checkpoint was submitted |

Allowed properties are limited to coarse placement/method/section/checkpoint,
provider, role, and internal proposal/connection identifiers. The validator
rejects phone numbers, email, names, questionnaire answers, messages, report
descriptions, photos, evidence, URLs, tokens, secrets, passwords, cookies and
addresses. Analytics write failure never changes product state.

The `/dev/analytics` reader is both demo-gated and admin-authorized. Do not add a
new event or property without updating the allowlist, privacy tests, this file,
and the retention/deletion analysis.
