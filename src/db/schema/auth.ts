import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    phoneNumber: text("phone_number").notNull().unique(),
    phoneNumberVerified: boolean("phone_number_verified")
      .default(false)
      .notNull(),
    birthDate: date("birth_date", { mode: "string" }).notNull(),
    gender: text("gender").notNull(),
    desiredGender: text("desired_gender").notNull(),
    activityRegion: text("activity_region").notNull(),
    affiliation: text("affiliation").default("").notNull(),
    occupation: text("occupation").default("").notNull(),
    adultConfirmed: boolean("adult_confirmed").notNull(),
    adultConfirmedAt: timestamp("adult_confirmed_at", {
      withTimezone: true,
    }).notNull(),
    termsAccepted: boolean("terms_accepted").notNull(),
    termsAcceptedAt: timestamp("terms_accepted_at", {
      withTimezone: true,
    }).notNull(),
    termsVersion: text("terms_version").notNull(),
    privacyAccepted: boolean("privacy_accepted").notNull(),
    privacyAcceptedAt: timestamp("privacy_accepted_at", {
      withTimezone: true,
    }).notNull(),
    privacyVersion: text("privacy_version").notNull(),
    marketingConsent: boolean("marketing_consent").default(false).notNull(),
    role: text("role").default("member").notNull(),
    accountStatus: text("account_status").default("active").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("user_email_lower_unique").on(sql`lower(${table.email})`),
    check(
      "user_phone_e164_check",
      sql`${table.phoneNumber} ~ '^\\+[1-9][0-9]{7,14}$'`,
    ),
    check(
      "user_gender_check",
      sql`${table.gender} in ('woman', 'man', 'non_binary')`,
    ),
    check(
      "user_desired_gender_check",
      sql`${table.desiredGender} in ('woman', 'man', 'all')`,
    ),
    check(
      "user_role_check",
      sql`${table.role} in ('member', 'operator', 'admin')`,
    ),
    check(
      "user_account_status_check",
      sql`${table.accountStatus} in ('active', 'suspended', 'deleted')`,
    ),
    check("user_adult_confirmation_check", sql`${table.adultConfirmed} = true`),
    check("user_terms_acceptance_check", sql`${table.termsAccepted} = true`),
    check("user_privacy_acceptance_check", sql`${table.privacyAccepted} = true`),
  ],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    uniqueIndex("account_provider_account_unique").on(
      table.providerId,
      table.accountId,
    ),
  ],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const rateLimit = pgTable(
  "rate_limit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull().unique(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));
