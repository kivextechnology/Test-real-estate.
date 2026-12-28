import { neon } from '@neondatabase/serverless';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('ERROR: DATABASE_URL is missing in .env.local');
  process.exit(1);
}

const sql = neon(databaseUrl);

async function setupTables() {
  console.log('Connecting to Neon PostgreSQL...');

  await sql`
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      invite_code TEXT UNIQUE NOT NULL,
      owner_email TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS staff_members (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'field_agent',
      active BOOLEAN NOT NULL DEFAULT true,
      direct_owner_access BOOLEAN NOT NULL DEFAULT false,
      permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
      invite_status TEXT NOT NULL DEFAULT 'Invited',
      avatar_color TEXT NOT NULL DEFAULT '#1E56C9',
      joined_at TEXT NOT NULL,
      target_deals INTEGER NOT NULL DEFAULT 6
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      source TEXT NOT NULL,
      budget_min BIGINT NOT NULL DEFAULT 0,
      budget_max BIGINT NOT NULL DEFAULT 0,
      looking_for TEXT NOT NULL,
      preferred_locations JSONB NOT NULL DEFAULT '[]'::jsonb,
      bhk_requirement TEXT NOT NULL DEFAULT '',
      assigned_staff_id TEXT,
      priority TEXT NOT NULL DEFAULT 'Warm',
      stage TEXT NOT NULL DEFAULT 'New Inquiry',
      next_follow_up_date TEXT NOT NULL DEFAULT '',
      next_follow_up_time TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      activities JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_by TEXT,
      created_at TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      project_name TEXT NOT NULL,
      category TEXT NOT NULL,
      transaction_type TEXT NOT NULL,
      price BIGINT NOT NULL DEFAULT 0,
      carpet_area INTEGER NOT NULL DEFAULT 0,
      super_built_up_area INTEGER NOT NULL DEFAULT 0,
      configuration TEXT NOT NULL DEFAULT '',
      locality TEXT NOT NULL DEFAULT '',
      amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
      status TEXT NOT NULL DEFAULT 'Available',
      owner_name TEXT NOT NULL DEFAULT '',
      owner_phone TEXT NOT NULL DEFAULT '',
      builder_payout_margin TEXT NOT NULL DEFAULT '',
      photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
      brochure_url TEXT NOT NULL DEFAULT '',
      floor_plan_url TEXT NOT NULL DEFAULT '',
      map_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS site_visits (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      lead_id TEXT NOT NULL,
      property_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Scheduled',
      rating INTEGER,
      liked_points TEXT,
      disliked_points TEXT,
      next_action TEXT,
      notes TEXT,
      created_by TEXT,
      offline_synced BOOLEAN NOT NULL DEFAULT true
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS whatsapp_templates (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      body TEXT NOT NULL,
      is_custom BOOLEAN NOT NULL DEFAULT false
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS staff_notifications (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      staff_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      read BOOLEAN NOT NULL DEFAULT false
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS workspace_snapshots (
      workspace_id TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  const tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `;

  console.log('Created / verified Neon PostgreSQL tables:');
  for (const row of tables) {
    console.log(' -', row.table_name);
  }
}

setupTables().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
