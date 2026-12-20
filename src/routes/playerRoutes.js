const express = require('express');
const db = require('../config/sqlite');
const authenticateJWT = require('../middleware/auth');
const requirePermission = require('../middleware/rbac');

const router = express.Router();

// GET /api/players/me - Player Profile & Stats
router.get('/me', authenticateJWT, requirePermission('profile:read'), (req, res) => {
  const profile = db.prepare(`
    SELECT u.id, u.username, r.name AS role, s.rank_points, s.wins, s.losses, s.coins
    FROM users u
    JOIN roles r ON u.role_id = r.id
    JOIN player_stats s ON u.id = s.user_id
    WHERE u.id = ?
  `).get(req.user.id);

  res.json(profile);
});

// GET /api/players/leaderboard - Top 20 SkyRivat Players
router.get('/leaderboard', authenticateJWT, requirePermission('leaderboard:read'), (req, res) => {
  const topPlayers = db.prepare(`
    SELECT u.username, s.rank_points, s.wins, s.losses
    FROM player_stats s
    JOIN users u ON s.user_id = u.id
    ORDER BY s.rank_points DESC, s.wins DESC
    LIMIT 20
  `).all();

  res.json(topPlayers);
});

module.exports = router;
