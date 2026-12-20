const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/sqlite');

const router = express.Router();

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const issueTokenPair = (user) => {
  const accessToken = jwt.sign(
    { id: user.id, username: user.username, role: user.role_name },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: '15m' }
  );

  const refreshToken = jwt.sign(
    { id: user.id, jti: crypto.randomUUID() },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: '7d' }
  );

  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)')
    .run(user.id, hashToken(refreshToken), expiresAt);

  return { accessToken, refreshToken };
};

// POST /api/auth/register
router.post('/register', (req, res) => {
  const { username, password, role = 'player' } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }

  const roleRow = db.prepare('SELECT id FROM roles WHERE name = ?').get(role);
  if (!roleRow) return res.status(400).json({ message: 'Invalid role specified' });

  const hashed = bcrypt.hashSync(password, 10);

  try {
    db.exec('BEGIN');
    const userInfo = db
      .prepare('INSERT INTO users (username, password, role_id) VALUES (?, ?, ?)')
      .run(username, hashed, roleRow.id);

    // Initialize default SkyRivat player stats
    db.prepare('INSERT INTO player_stats (user_id) VALUES (?)').run(userInfo.lastInsertRowid);
    db.exec('COMMIT');

    res.status(201).json({ id: Number(userInfo.lastInsertRowid), username, role });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(409).json({ message: 'Username already taken' });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare(`
    SELECT u.id, u.username, u.password, r.name AS role_name
    FROM users u
    JOIN roles r ON u.role_id = r.id
    WHERE u.username = ?
  `).get(username);

  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const tokens = issueTokenPair(user);
  res.json({
    user: { id: user.id, username: user.username, role: user.role_name },
    ...tokens
  });
});

// POST /api/auth/refresh (Token Rotation)
router.post('/refresh', (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(400).json({ message: 'Refresh token required' });

  let payload;
  try {
    payload = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
  } catch {
    return res.status(403).json({ message: 'Invalid or expired refresh token' });
  }

  const tokenHash = hashToken(refreshToken);
  const stored = db.prepare('SELECT * FROM refresh_tokens WHERE token_hash = ?').get(tokenHash);

  // Reuse detection: if token was already revoked, revoke all sessions for this user
  if (!stored || stored.revoked === 1 || stored.expires_at < Date.now()) {
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?').run(payload.id);
    return res.status(403).json({ message: 'Refresh token compromised or expired. Please log in again.' });
  }

  // Revoke current token and issue a fresh pair
  db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE id = ?').run(stored.id);

  const user = db.prepare(`
    SELECT u.id, u.username, r.name AS role_name
    FROM users u JOIN roles r ON u.role_id = r.id
    WHERE u.id = ?
  `).get(payload.id);

  const newTokens = issueTokenPair(user);
  res.json(newTokens);
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) {
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?')
      .run(hashToken(refreshToken));
  }
  res.json({ message: 'Logged out successfully' });
});

module.exports = router;
