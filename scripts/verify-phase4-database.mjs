import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");

const database = new URL(databaseUrl);
if (
  process.env.NODE_ENV !== "production" &&
  !["localhost", "127.0.0.1", "::1"].includes(database.hostname)
) {
  throw new Error(
    "Phase 4 database verification refused: use a local PostgreSQL database.",
  );
}

const sql = postgres(databaseUrl, { max: 1 });

function assert(condition, message) {
  if (!condition) throw new Error(`PHASE4_DATABASE_VERIFICATION_FAILED:${message}`);
}

try {
  const requiredTables = [
    "introduction_connection",
    "connection_participant",
    "contact_share_consent",
    "payment_obligation",
    "payment_attempt",
    "payment_event",
    "refund_request",
    "contact_access_ledger",
  ];
  const tables = await sql`
    select table_name
      from information_schema.tables
     where table_schema = 'public'
       and table_name in ${sql(requiredTables)}
  `;
  assert(tables.length === requiredTables.length, "required tables are missing");

  const [migration] = await sql`
    select count(*)::int as count
      from drizzle.__drizzle_migrations
  `;
  assert(migration.count >= 5, "migrations 0000 through 0004 are not applied");

  const [appendOnlyTrigger] = await sql`
    select count(*)::int as count
      from pg_trigger
     where tgrelid = 'contact_access_ledger'::regclass
       and tgname = 'contact_access_ledger_append_only'
       and not tgisinternal
  `;
  assert(appendOnlyTrigger.count === 1, "contact ledger append-only trigger missing");

  const [invalidMoney] = await sql`
    select count(*)::int as count
      from payment_obligation
     where currency <> 'KRW' or amount <= 0
  `;
  assert(invalidMoney.count === 0, "invalid immutable payment amount or currency");

  const [invalidObligationCount] = await sql`
    select count(*)::int as count
      from (
        select connection_id
          from payment_obligation
         group by connection_id
        having count(*) <> 2
      ) invalid
  `;
  assert(invalidObligationCount.count === 0, "connection payment obligations are not bilateral");

  const [invalidPaidConnection] = await sql`
    select count(*)::int as count
      from introduction_connection c
     where c.status in ('fully_paid', 'contact_revealed')
       and (
         select count(*)
           from payment_obligation po
          where po.connection_id = c.id and po.state = 'paid'
       ) <> 2
  `;
  assert(invalidPaidConnection.count === 0, "contact-capable connection is not fully paid");

  const [invalidContactAccess] = await sql`
    select count(*)::int as count
      from contact_access_ledger cal
      join introduction_connection c on c.id = cal.connection_id
     where c.status <> 'contact_revealed'
        or not exists (
          select 1
            from connection_participant cp
           where cp.connection_id = cal.connection_id
             and cp.user_id = cal.viewer_user_id
        )
        or (
          select count(*)
            from payment_obligation po
           where po.connection_id = cal.connection_id and po.state = 'paid'
        ) <> 2
  `;
  assert(invalidContactAccess.count === 0, "unauthorized contact-access ledger entry");

  const [phoneLeak] = await sql`
    select count(*)::int as count
      from contact_access_ledger
     where request_metadata::text ~ '\\+?82[0-9]{8,}'
        or coalesce(reason, '') ~ '\\+?82[0-9]{8,}'
  `;
  assert(phoneLeak.count === 0, "full phone number found in contact-access ledger");

  const [duplicateProviderKeys] = await sql`
    select count(*)::int as count
      from (
        select provider_payment_key
          from payment_obligation
         where provider_payment_key is not null
         group by provider_payment_key
        having count(*) > 1
      ) duplicates
  `;
  assert(duplicateProviderKeys.count === 0, "duplicate provider payment key");

  const [failedRefunds] = await sql`
    select count(*)::int as count
      from refund_request
     where status = 'failed'
  `;
  const [connections] = await sql`
    select count(*)::int as count
      from introduction_connection
  `;
  const [obligations] = await sql`
    select count(*)::int as count
      from payment_obligation
  `;

  console.log(
    JSON.stringify(
      {
        verified: true,
        appliedMigrations: migration.count,
        connections: connections.count,
        paymentObligations: obligations.count,
        failedRefundsRequiringReconciliation: failedRefunds.count,
        contactLedgerAppendOnly: true,
        contactLedgerPhoneLeakCount: phoneLeak.count,
      },
      null,
      2,
    ),
  );
} finally {
  await sql.end();
}
