import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const founderReviewItem = pgTable(
  "founder_review_item",
  {
    id: text("id").primaryKey(),
    route: text("route").notNull(),
    role: text("role").notNull(),
    scenario: text("scenario").notNull(),
    category: text("category").notNull(),
    observation: text("observation").notNull(),
    desiredChange: text("desired_change").default("").notNull(),
    priority: text("priority").notNull(),
    screenshotReference: text("screenshot_reference").default("").notNull(),
    status: text("status").default("open").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (table) => [
    index("founder_review_priority_status_idx").on(
      table.priority,
      table.status,
      table.createdAt,
    ),
    index("founder_review_category_idx").on(table.category, table.createdAt),
    check(
      "founder_review_role_check",
      sql`${table.role} in ('public', 'member', 'operator', 'admin')`,
    ),
    check(
      "founder_review_category_check",
      sql`${table.category} in ('copy', 'visual_design', 'flow', 'profile_question', 'matching_rule', 'privacy_notice', 'payment', 'admin_tool', 'bug', 'idea')`,
    ),
    check(
      "founder_review_priority_check",
      sql`${table.priority} in ('critical', 'high', 'medium', 'low')`,
    ),
    check(
      "founder_review_status_check",
      sql`${table.status} in ('open', 'decided', 'implemented', 'deferred')`,
    ),
    check(
      "founder_review_route_length_check",
      sql`length(${table.route}) between 1 and 240`,
    ),
    check(
      "founder_review_observation_length_check",
      sql`length(${table.observation}) between 5 and 3000`,
    ),
  ],
);

export const analyticsEvent = pgTable(
  "analytics_event",
  {
    id: text("id").primaryKey(),
    eventName: text("event_name").notNull(),
    userId: text("user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    route: text("route"),
    properties: jsonb("properties")
      .$type<Record<string, string | number | boolean | null>>()
      .default({})
      .notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("analytics_event_name_time_idx").on(
      table.eventName,
      table.occurredAt,
    ),
    index("analytics_event_user_time_idx").on(table.userId, table.occurredAt),
    check(
      "analytics_event_name_check",
      sql`${table.eventName} in ('landing_cta_selected', 'signup_started', 'signup_completed', 'onboarding_step_completed', 'profile_submitted', 'profile_approved', 'introduction_viewed', 'introduction_accepted', 'introduction_declined', 'contact_consent_completed', 'payment_initiated', 'own_payment_verified', 'connection_completed', 'feedback_submitted')`,
    ),
  ],
);

export const demoOtpDelivery = pgTable(
  "demo_otp_delivery",
  {
    id: text("id").primaryKey(),
    phoneLastFour: text("phone_last_four").notNull(),
    code: text("code").notNull(),
    purpose: text("purpose").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("demo_otp_delivery_created_idx").on(table.createdAt),
    check(
      "demo_otp_delivery_phone_suffix_check",
      sql`${table.phoneLastFour} ~ '^[0-9]{4}$'`,
    ),
    check(
      "demo_otp_delivery_code_check",
      sql`${table.code} ~ '^[0-9]{6}$'`,
    ),
    check(
      "demo_otp_delivery_purpose_check",
      sql`${table.purpose} in ('phone-verification', 'password-reset')`,
    ),
  ],
);
