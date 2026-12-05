CREATE TABLE IF NOT EXISTS settings (
  guild_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT,
  parameters JSONB,
  PRIMARY KEY (guild_id, key)
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS leveling (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  xp INTEGER NOT NULL,
  PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS moderation (
  guild_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  type TEXT NOT NULL,
  moderator_id TEXT,
  reason TEXT,
  id INTEGER NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ,
  PRIMARY KEY (guild_id, id)
);

CREATE TABLE IF NOT EXISTS news (
  guild_id TEXT,
  title TEXT,
  body TEXT,
  author_id TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  message_id TEXT,
  image_url TEXT,
  id INTEGER,
  category_id TEXT,
  PRIMARY KEY (guild_id, id)
);

CREATE TABLE IF NOT EXISTS starboard (
  guild_id TEXT,
  message_id TEXT,
  channel_id TEXT,
  author_id TEXT,
  star_message_id TEXT,
  stars INTEGER,
  timestamp TIMESTAMPTZ,
  PRIMARY KEY (guild_id, message_id)
);

CREATE TABLE IF NOT EXISTS itk_requestors (
  guild_id TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (guild_id, entity_id)
);

CREATE TABLE IF NOT EXISTS itk_held_moderation (
  guild_id TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  mod_payload JSONB NOT NULL,
  guid TEXT NOT NULL PRIMARY KEY,
  action TEXT NOT NULL
);
