const sqlite = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const Database = sqlite.Database ?? sqlite.DatabaseSync;
fs.mkdirSync(path.join(__dirname, '../../data'), { recursive: true });

const db = new Database(path.join(__dirname, '../../data/skyrivat.sqlite'), { timeout: 5000 });

// Enable WAL mode and foreign key constraints (PRAGMAs must run via db.exec)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
`);

db.exec(`
  -- 1. Roles & Granular Permissions
  CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL
  ) STRICT;

  CREATE TABLE IF NOT EXISTS permissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL
  ) STRICT;

  CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
  ) STRICT;

  -- 2. Users & Refresh Tokens
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role_id INTEGER NOT NULL REFERENCES roles(id),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  ) STRICT;

  CREATE TABLE IF NOT EXISTS refresh_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at INTEGER NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0
  ) STRICT;

  -- 3. Relational Player Stats (for Leaderboards)
  CREATE TABLE IF NOT EXISTS player_stats (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    rank_points INTEGER NOT NULL DEFAULT 1000,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    coins INTEGER NOT NULL DEFAULT 100
  ) STRICT;
`);

// Seed initial roles and permissions idempotently
const seedRBAC = () => {
  const roles = ['player', 'qa_tester', 'level_designer', 'admin'];
  const permissions = [
    'profile:read',
    'leaderboard:read',
    'match:read',
    'match:submit',
    'island:write',
    'match:delete'
  ];

  const insertRole = db.prepare('INSERT OR IGNORE INTO roles (name) VALUES (?)');
  const insertPerm = db.prepare('INSERT OR IGNORE INTO permissions (slug) VALUES (?)');

  roles.forEach((r) => insertRole.run(r));
  permissions.forEach((p) => insertPerm.run(p));

  const rolePermMap = {
    player: ['profile:read', 'leaderboard:read', 'match:read', 'match:submit'],
    qa_tester: ['profile:read', 'leaderboard:read', 'match:read', 'match:submit', 'match:delete'],
    level_designer: ['profile:read', 'leaderboard:read', 'match:read', 'island:write'],
    admin: permissions // All permissions
  };

  const getRoleId = db.prepare('SELECT id FROM roles WHERE name = ?');
  const getPermId = db.prepare('SELECT id FROM permissions WHERE slug = ?');
  const linkRolePerm = db.prepare(
    'INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)'
  );

  for (const [roleName, slugs] of Object.entries(rolePermMap)) {
    const role = getRoleId.get(roleName);
    for (const slug of slugs) {
      const perm = getPermId.get(slug);
      if (role && perm) linkRolePerm.run(role.id, perm.id);
    }
  }
};

seedRBAC();

module.exports = db;
