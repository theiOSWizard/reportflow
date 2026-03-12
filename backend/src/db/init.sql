-- ReportFlow Database Schema
-- Run automatically on first postgres container start

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── Organizations ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  plan VARCHAR(50) NOT NULL DEFAULT 'starter', -- starter | professional | business
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Users ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255),
  role VARCHAR(50) NOT NULL DEFAULT 'viewer', -- admin | viewer
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_org_id ON users(org_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ── Data Sources (integrations) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS data_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  platform VARCHAR(50) NOT NULL, -- stripe | chargebee | recurly
  credentials JSONB NOT NULL DEFAULT '{}', -- encrypted in app layer
  sync_status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending | syncing | synced | error
  last_synced_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, platform)
);

CREATE INDEX IF NOT EXISTS idx_data_sources_org_id ON data_sources(org_id);

-- ── Synced Subscriptions ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS synced_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source_id UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
  external_id VARCHAR(255) NOT NULL,
  customer_id VARCHAR(255),
  customer_email VARCHAR(255),
  plan_name VARCHAR(255),
  mrr_cents INTEGER NOT NULL DEFAULT 0,
  currency VARCHAR(10) NOT NULL DEFAULT 'usd',
  status VARCHAR(50) NOT NULL, -- active | cancelled | trialing | past_due
  trial_end TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(source_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_subs_org_id ON synced_subscriptions(org_id);
CREATE INDEX IF NOT EXISTS idx_subs_status ON synced_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subs_started_at ON synced_subscriptions(started_at);

-- ── Synced Invoices ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS synced_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source_id UUID NOT NULL REFERENCES data_sources(id) ON DELETE CASCADE,
  external_id VARCHAR(255) NOT NULL,
  subscription_id VARCHAR(255),
  customer_id VARCHAR(255),
  customer_email VARCHAR(255),
  amount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  currency VARCHAR(10) NOT NULL DEFAULT 'usd',
  status VARCHAR(50) NOT NULL, -- paid | open | void | uncollectible
  paid_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(source_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_invoices_org_id ON synced_invoices(org_id);
CREATE INDEX IF NOT EXISTS idx_invoices_paid_at ON synced_invoices(paid_at);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON synced_invoices(status);

-- ── Reports ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  config JSONB NOT NULL DEFAULT '{}',
  created_by UUID NOT NULL REFERENCES users(id),
  deleted_at TIMESTAMPTZ, -- soft delete
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_org_id ON reports(org_id);
CREATE INDEX IF NOT EXISTS idx_reports_deleted_at ON reports(deleted_at);

-- ── Report Schedules ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS report_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  cron_expr VARCHAR(100) NOT NULL, -- e.g. "0 9 * * 1" = every Monday 9am
  recipients JSONB NOT NULL DEFAULT '[]', -- [{type: "email", value: "..."}, {type: "slack", value: "..."}]
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_schedules_org_id ON report_schedules(org_id);

-- ── Report Exports ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS report_exports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  format VARCHAR(10) NOT NULL, -- pdf | csv
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending | processing | ready | failed
  file_url TEXT,
  error_message TEXT,
  requested_by UUID NOT NULL REFERENCES users(id),
  generated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exports_org_id ON report_exports(org_id);
CREATE INDEX IF NOT EXISTS idx_exports_report_id ON report_exports(report_id);

-- ── Refresh Tokens ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);

-- ── Seed Demo Org (for local dev) ─────────────────────────────────────────────
INSERT INTO organizations (id, name, plan)
VALUES ('00000000-0000-0000-0000-000000000001', 'Demo Company', 'professional')
ON CONFLICT DO NOTHING;

-- Password: demo1234 (bcrypt hash)
INSERT INTO users (id, org_id, email, password_hash, full_name, role)
VALUES (
  '00000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000001',
  'demo@reportflow.io',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', -- demo1234
  'Demo Admin',
  'admin'
) ON CONFLICT DO NOTHING;
