import { DatabaseSync } from "node:sqlite";

/**
 * Small schema migration helper on top of the built-in node:sqlite (synchronous,
 * zero dependencies). Schema is additive and idempotent via CREATE TABLE IF NOT EXISTS.
 */
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  migrate(db);
  return db;
}

export function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      encrypted INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS llm_providers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'openai-compatible',
      base_url TEXT NOT NULL,
      api_key_enc TEXT,
      default_model TEXT,
      extra_json TEXT,
      provider_type TEXT NOT NULL DEFAULT 'chat',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS voice_providers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('tts','asr')),
      vendor TEXT NOT NULL,
      base_url TEXT,
      credential_enc TEXT,
      region TEXT,
      default_voice TEXT,
      default_model TEXT,
      sample_rate INTEGER NOT NULL DEFAULT 16000,
      capabilities_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS voices (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL REFERENCES voice_providers(id) ON DELETE CASCADE,
      voice_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      language TEXT,
      gender TEXT
    );

    CREATE TABLE IF NOT EXISTS avatars (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      cover_path TEXT,
      key_color TEXT NOT NULL DEFAULT '#00B140',
      chroma_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatar_assets (
      id TEXT PRIMARY KEY,
      avatar_id TEXT NOT NULL REFERENCES avatars(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('idle','talking','cover')),
      path TEXT NOT NULL,
      width INTEGER,
      height INTEGER,
      duration_ms INTEGER,
      fps REAL,
      codec TEXT,
      size_bytes INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS knowledge_bases (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      embedding_provider_id TEXT REFERENCES llm_providers(id) ON DELETE SET NULL,
      embedding_model TEXT,
      chunk_size INTEGER NOT NULL DEFAULT 800,
      overlap INTEGER NOT NULL DEFAULT 120,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      kb_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      mime TEXT,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      error TEXT,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chunks (
      id TEXT PRIMARY KEY,
      doc_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      kb_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      ord INTEGER NOT NULL,
      content TEXT NOT NULL,
      token_count INTEGER NOT NULL DEFAULT 0,
      embedding_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_chunks_kb ON chunks(kb_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(doc_id);

    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      llm_provider_id TEXT REFERENCES llm_providers(id) ON DELETE SET NULL,
      model TEXT,
      system_prompt TEXT NOT NULL DEFAULT '',
      temperature REAL NOT NULL DEFAULT 0.3,
      max_tokens INTEGER NOT NULL DEFAULT 800,
      avatar_id TEXT REFERENCES avatars(id) ON DELETE SET NULL,
      tts_provider_id TEXT REFERENCES voice_providers(id) ON DELETE SET NULL,
      tts_voice TEXT,
      tts_speed REAL NOT NULL DEFAULT 1.0,
      asr_provider_id TEXT REFERENCES voice_providers(id) ON DELETE SET NULL,
      asr_language TEXT NOT NULL DEFAULT 'zh',
      greeting TEXT NOT NULL DEFAULT '',
      fallback_text TEXT NOT NULL DEFAULT '',
      top_k INTEGER NOT NULL DEFAULT 5,
      score_threshold REAL NOT NULL DEFAULT 0.3,
      kb_ids_json TEXT NOT NULL DEFAULT '[]',
      max_turns INTEGER NOT NULL DEFAULT 8,
      citations INTEGER NOT NULL DEFAULT 1,
      thinking_mode INTEGER NOT NULL DEFAULT 0,
      show_text INTEGER NOT NULL DEFAULT 1,
      text_position TEXT NOT NULL DEFAULT 'bottom',
      avatar_position TEXT NOT NULL DEFAULT 'center',
      input_mode TEXT NOT NULL DEFAULT 'both',
      page_title TEXT NOT NULL DEFAULT '',
      page_logo TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_keys (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
      key_hash TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      origins_json TEXT NOT NULL DEFAULT '[]',
      rate_limit_per_min INTEGER NOT NULL DEFAULT 30,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_used_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_agent_keys_agent ON agent_keys(agent_id);
  `);

  // Additive migrations for databases created before a column existed.
  const llmCols = (db.prepare("PRAGMA table_info(llm_providers)").all() as Array<{ name: string }>).map((c) => c.name);
  if (!llmCols.includes("provider_type")) {
    db.exec("ALTER TABLE llm_providers ADD COLUMN provider_type TEXT NOT NULL DEFAULT 'chat'");
    // Providers already referenced by a knowledge base are embedding providers.
    db.exec("UPDATE llm_providers SET provider_type='embedding' WHERE id IN (SELECT embedding_provider_id FROM knowledge_bases WHERE embedding_provider_id IS NOT NULL)");
  }

  // Agent presentation / behaviour options added in v0.2.
  const agentCols = (db.prepare("PRAGMA table_info(agents)").all() as Array<{ name: string }>).map((c) => c.name);
  const agentMigrations: Array<[string, string]> = [
    ["thinking_mode", "INTEGER NOT NULL DEFAULT 0"],
    ["show_text", "INTEGER NOT NULL DEFAULT 1"],
    ["text_position", "TEXT NOT NULL DEFAULT 'bottom'"],
    ["avatar_position", "TEXT NOT NULL DEFAULT 'center'"],
    ["input_mode", "TEXT NOT NULL DEFAULT 'both'"],
    ["page_title", "TEXT NOT NULL DEFAULT ''"],
    ["page_logo", "TEXT NOT NULL DEFAULT ''"]
  ];
  for (const [name, ddl] of agentMigrations) {
    if (!agentCols.includes(name)) db.exec(`ALTER TABLE agents ADD COLUMN ${name} ${ddl}`);
  }
}
