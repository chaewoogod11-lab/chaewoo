# Product design system

This document is the visual source of truth for the private matchmaking product.
It covers presentation only. Authentication, authorization, profile review,
matching, payment, safety, privacy, audit, and data-lifecycle behavior remain
defined by the existing product and security documents.

## Product idea

**Private introductions, thoughtfully selected.**

The product is a quiet, curated process rather than a public profile market. The
interface should feel selective, human, warm, premium, trustworthy, calm, and
slightly mysterious. It should read more like an attentive recommendation from
a person than a dating-app feed or an algorithmic verdict.

The primary visual reference is editorial digital-product design: oversized
type, strong hierarchy, generous negative space, asymmetric composition, thin
rules, art-directed interface demonstrations, and controlled section changes.
It is not a literal recreation of any reference site.

## Principles

1. **Typography before decoration.** Scale, rhythm, and line breaks establish
   identity before imagery, gradients, or ornamental elements.
2. **Space separates ideas.** Use vertical distance and rules instead of placing
   every concept inside a card.
3. **Privacy is visible.** Explain what is hidden, who can see it, and when it
   becomes available near the relevant action.
4. **One state leads.** Member screens give the current status and next action
   clear priority; supporting links remain secondary.
5. **Operational density is intentional.** Admin tools share the brand palette
   but use compact navigation, tables, filters, and aligned comparisons.
6. **Motion supports comprehension.** Transitions clarify hover, focus, and
   disclosure state. Content never waits for animation.
7. **Korean copy is calm and exact.** No exaggerated romance, fake urgency,
   social proof, blame, or compatibility claims.

## Color tokens

Tokens live in `src/app/globals.css` and must be reused rather than copied as
one-off values.

| Token | Value | Role |
| --- | --- | --- |
| `--background` | `#F3F0E9` | Warm page canvas |
| `--background-subtle` | `#E9E5DC` | Quiet grouped areas |
| `--surface` | `#FAF8F3` | Primary panels |
| `--surface-elevated` | `#FFFFFF` | Inputs and elevated surfaces |
| `--foreground` | `#171615` | Primary text |
| `--foreground-secondary` | `#5F5B55` | Supporting body text |
| `--foreground-muted` | `#8B857D` | Metadata and helper text |
| `--border` | `#D6D0C6` | Standard dividers |
| `--border-strong` | `#AAA39A` | Structural dividers |
| `--accent` | `#941F32` | Primary actions and key moments |
| `--accent-hover` | `#791827` | Primary-action hover |
| `--accent-soft` | `#EADADD` | Selected or emphasized quiet state |
| `--success` | `#32664B` | Confirmed state |
| `--warning` | `#91661B` | Attention or pending state |
| `--danger` | `#A32B2B` | Destructive and error state |

Crimson should normally occupy less than ten percent of a screen. Status is
always communicated with text or shape in addition to color.

## Typography

The primary stack uses an available Korean-first grotesk: Pretendard, SUIT,
Noto Sans KR, Apple SD Gothic Neo, and system sans-serif fallbacks. No remote
font request is required, avoiding CSP changes and layout shift.

- Hero display: `clamp(3.5rem, 7.6vw, 8.6rem)`
- Large section heading: `clamp(2.75rem, 6vw, 6.5rem)`
- Page title: `clamp(2.25rem, 4.5vw, 4.5rem)`
- Operational page title: up to `3.8rem`
- Body: `0.9375rem–1rem`
- Large body: `1.05rem–1.35rem`
- Editorial label: `0.62rem–0.72rem`, short uppercase text only

Display headings use tight line height and tracking. Long Korean body copy does
not use wide letter spacing. Intentional line breaks must remain readable at
360px without isolated single characters.

## Spacing and layout

The layout follows a fluid editorial grid up to `1440px`.

- Page gutter: `clamp(20px, 5vw, 96px)`
- Reading width: `720px`
- Form width: about `640px–672px`
- Operational width: up to `1600px`
- Marketing section rhythm: `128px–240px` desktop, `112px–144px` mobile
- Base spacing family: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128,
  160, 192, and 240px

Marketing sections may use asymmetric copy/visual relationships. Forms remain
predictable and narrow. Admin pages prioritize usable width and horizontal table
scrolling rather than shrinking columns below readability.

## Radius, borders, and shadows

- Controls: `10px`
- Standard panels: `16px`
- Large visual frames: `22px`
- Pills: only for statuses, tags, or compact step indicators
- Standard border: `1px`
- Elevated shadow: wide, low-opacity, and used only for auth or art-directed
  product frames

Prefer rules, subtle surface changes, and whitespace. Do not use a rounded card
for every section.

## Motion

- Micro interaction: `130–180ms`
- Standard transition: `180–260ms`
- Entrances, when used later: `300–500ms ease-out`
- No bounce, cursor effects, magnetic controls, scroll hijacking, heavy parallax,
  text scattering, or animation required to access information

`prefers-reduced-motion: reduce` disables smooth scrolling, transitions, and
decorative transforms. The product must be complete with motion off.

## Image direction

Product-interface imagery is the primary visual material. Landing examples use
generic, non-identifying interface states and clearly private placeholders.
They must not contain real member data or imply a real testimonial.

If photography is introduced later, use low-saturation candid crops, natural
urban or architectural settings, neutral clothing, subtle grain, and partial
details. Avoid generic smiling couples, wedding imagery, profile bubbles, and
swipe-card stacks.

Private member photos remain protected by the existing signed-delivery path.
Design changes must never turn them into static imports or public URLs.

## Component rules

- `SectionLabel`: short editorial context; never a substitute for a heading.
- `DisplayHeading`: large marketing headline with responsive type.
- `EditorialIntro`: section heading and optional supporting copy on an
  asymmetric grid.
- `.button-primary`: one principal action per decision area.
- `.button-secondary`: reversible or lower-priority action; decline and support
  paths remain visible.
- `.field`: visible label, clear helper/error text, and native semantics.
- `.status-pill`: concise state label with a dot and text; never color only.
- `.privacy-explanation`: local disclosure boundary, drawn as a restrained rule.
- `.result-card`: focused transition or outcome surface, not a generic container.
- `.admin-table`: genuinely tabular operational data with an intentional narrow
  screen overflow strategy.
- `.internal-notes-panel`: visually distinct from member-entered facts and
  calculated indicators.

New abstractions should represent a repeated visual or semantic contract, not a
single one-off block.

## Marketing versus application UI

Marketing uses large type, long vertical rhythm, asymmetric compositions, and
art-directed product demonstrations. It explains the complete private process,
including payment and refund conditions, without fictional social proof.

Member application screens reduce scale and place the current state, next action,
privacy boundary, and support path first. Onboarding feels like a private
interview: a persistent seven-step progress model, narrow readable forms, save
reassurance, and clear next/back actions.

Operator and admin screens use the same warm canvas, crimson accents, and type
family but switch to a dark compact navigation rail, dense controls, tables,
aligned comparisons, and restrained state indicators.

## Accessibility

- Preserve semantic landmarks and heading order.
- Keep native form controls, labels, fieldsets, progress, details/summary, and
  tables wherever their semantics fit.
- Maintain visible focus with at least a 3px outline and offset.
- Important mobile actions and inputs are at least 44px high.
- Error and status messages retain their existing live regions.
- Dialogs added later must manage focus and close on Escape.
- Layouts must work at 360, 390, 430, 768, 1024, 1280, 1440, and 1728px.
- Never depend on hover or color alone.
- Verify Korean text at 200% zoom and with VoiceOver before production launch.

## Prohibited patterns

- Pink/purple SaaS gradients or bright dating-app pink
- Hearts, roses, swipe cards, floating profile bubbles, and gamified completion
- Fake scarcity, candidate counts, compatibility percentages, and testimonials
- Glassmorphism, neumorphism, glowing borders, or heavy shadows
- Decorative stock couples or wedding/luxury-hotel imagery
- Custom cursors, cursor-following effects, magnetic buttons, scroll hijacking,
  autoplay video, heavy WebGL, or mandatory animation
- Hidden decline, cancellation, refund, report, block, or support actions
- Client-side movement of payment, authorization, or contact-release logic

