import pg from "pg";
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5000,
});
export async function migrate() {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(771289)");
    await c.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE IF NOT EXISTS users (
        id uuid PRIMARY KEY, email text UNIQUE NOT NULL, name text NOT NULL, password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), expires_at timestamptz NOT NULL
      );
      CREATE TABLE IF NOT EXISTS entities (
        id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users(id), type text NOT NULL CHECK(type IN ('task','project','section','label','filter')),
        data jsonb NOT NULL, version integer NOT NULL DEFAULT 1, deleted_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS entities_owner_type ON entities(owner_id, type);
      CREATE TABLE IF NOT EXISTS changes (
        seq bigserial PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users(id), entity jsonb NOT NULL
      );
      CREATE INDEX IF NOT EXISTS changes_owner_seq ON changes(owner_id,seq);
      CREATE TABLE IF NOT EXISTS operations (
        id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users(id), result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS completions (
        id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users(id), task_id uuid NOT NULL, occurrence text NOT NULL,
        completed_at timestamptz NOT NULL DEFAULT now(), UNIQUE(task_id,occurrence)
      );
      INSERT INTO schema_migrations(version) VALUES (1) ON CONFLICT DO NOTHING;
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users(id), subscription jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS push_events (
        id uuid NOT NULL, subscription_id text NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
        owner_id uuid NOT NULL REFERENCES users(id), title text NOT NULL, body text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(id, subscription_id)
      );
      INSERT INTO schema_migrations(version) VALUES (7) ON CONFLICT DO NOTHING;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS push_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE push_events ADD COLUMN IF NOT EXISTS category text;
      INSERT INTO schema_migrations(version) VALUES (9) ON CONFLICT DO NOTHING;
      CREATE TABLE IF NOT EXISTS daily_push_summaries (
        owner_id uuid NOT NULL REFERENCES users(id),
        subscription_id text NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
        day date NOT NULL, PRIMARY KEY(owner_id, subscription_id, day)
      );
      INSERT INTO schema_migrations(version) VALUES (8) ON CONFLICT DO NOTHING;
      CREATE TABLE IF NOT EXISTS reminder_deliveries (
        task_id uuid NOT NULL, reminder_at text NOT NULL, subscription_id text NOT NULL,
        delivered_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(task_id,reminder_at,subscription_id)
      );
      INSERT INTO schema_migrations(version) VALUES (2) ON CONFLICT DO NOTHING;
      CREATE TABLE IF NOT EXISTS mcp_clients (
        id text PRIMARY KEY, name text NOT NULL, redirect_uris jsonb NOT NULL,
        auth_method text NOT NULL, secret_hash text, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS mcp_auth_requests (
        id text PRIMARY KEY, client_id text NOT NULL REFERENCES mcp_clients(id), redirect_uri text NOT NULL,
        scope text NOT NULL, state text, challenge text NOT NULL, resource text NOT NULL,
        expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes'
      );
      CREATE TABLE IF NOT EXISTS mcp_connections (
        id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users(id), client_id text REFERENCES mcp_clients(id),
        name text NOT NULL, scope text NOT NULL, resource text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), last_used_at timestamptz, revoked_at timestamptz
      );
      CREATE INDEX IF NOT EXISTS mcp_connections_owner ON mcp_connections(owner_id);
      CREATE TABLE IF NOT EXISTS mcp_codes (
        code_hash text PRIMARY KEY, connection_id uuid NOT NULL REFERENCES mcp_connections(id),
        redirect_uri text NOT NULL, challenge text NOT NULL,
        expires_at timestamptz NOT NULL DEFAULT now()+interval '2 minutes'
      );
      CREATE TABLE IF NOT EXISTS mcp_tokens (
        token_hash text PRIMARY KEY, connection_id uuid NOT NULL REFERENCES mcp_connections(id),
        kind text NOT NULL CHECK(kind IN ('access','refresh')), expires_at timestamptz NOT NULL, used_at timestamptz
      );
      CREATE INDEX IF NOT EXISTS mcp_tokens_connection ON mcp_tokens(connection_id);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_hash text;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret text;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step bigint;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_secret text;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_expires_at timestamptz;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar text;
      CREATE INDEX IF NOT EXISTS completions_owner_date ON completions(owner_id, completed_at);
      WITH migration AS (
        INSERT INTO schema_migrations(version) VALUES (6) ON CONFLICT DO NOTHING RETURNING version
      ), ranked AS (
        SELECT c.id, e.data->>'completedAt' AS completed,
          row_number() OVER (PARTITION BY c.task_id ORDER BY c.completed_at DESC, c.id DESC) AS rank
        FROM completions c JOIN entities e ON e.id=c.task_id AND e.owner_id=c.owner_id
        WHERE c.occurrence LIKE 'once:%' AND EXISTS (SELECT 1 FROM migration)
      )
      DELETE FROM completions c USING ranked r WHERE c.id=r.id AND (r.completed IS NULL OR r.rank > 1);
      INSERT INTO schema_migrations(version) VALUES (5) ON CONFLICT DO NOTHING;
      INSERT INTO schema_migrations(version) VALUES (4) ON CONFLICT DO NOTHING;
      INSERT INTO schema_migrations(version) VALUES (3) ON CONFLICT DO NOTHING;
    `);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
