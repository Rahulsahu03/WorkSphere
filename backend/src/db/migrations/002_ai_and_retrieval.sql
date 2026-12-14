-- WorkSphere AI Metadata, Retrieval Chunks & Human-Approved Action Proposals (Assessment 03 & 04 Extensions)

CREATE TABLE IF NOT EXISTS ai_requests (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_role TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'cancelled', 'refused', 'error')),
  latency_ms INTEGER NOT NULL DEFAULT 0,
  token_estimate INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_requests_org ON ai_requests (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_document_chunks (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('project', 'task', 'workflow', 'milestone')),
  source_id TEXT NOT NULL,
  access_scope TEXT NOT NULL DEFAULT 'organization' CHECK (access_scope IN ('organization', 'manager_only', 'assignee_or_manager')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  embedding_version TEXT NOT NULL DEFAULT 'v1-bow64',
  embedding_json JSONB NOT NULL DEFAULT '[]',
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  retention_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_chunks_tenant_active
  ON ai_document_chunks (organization_id, is_revoked);

CREATE TABLE IF NOT EXISTS ai_action_proposals (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  proposed_by_user_id TEXT NOT NULL REFERENCES users(id),
  approved_by_user_id TEXT REFERENCES users(id),
  action_type TEXT NOT NULL,
  action_payload JSONB NOT NULL DEFAULT '{}',
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved_executed', 'rejected', 'failed')),
  result_json JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  UNIQUE (organization_id, idempotency_key)
);
