const express = require('express');
const db = require('../config/sqlite');
const { matchesDb, islandsDb } = require('../config/nedb');
const authenticateJWT = require('../middleware/auth');
const requirePermission = require('../middleware/rbac');

const router = express.Router();

// POST /api/game/matches - Submit multiplayer match result (NoSQL log + SQLite stat update)
router.post('/matches', authenticateJWT, requirePermission('match:submit'), async (req, res) => {
  const { islandId, won, kills, deaths, durationSec, telemetry } = req.body;

  // 1. Store rich match details in Embedded NoSQL (NeDB)
  const matchRecord = await matchesDb.insertAsync({
    playerId: req.user.id,
    username: req.user.username,
    islandId,
    won: Boolean(won),
    kills: kills ?? 0,
    deaths: deaths ?? 0,
    durationSec: durationSec ?? 0,
    telemetry: telemetry ?? {}, // Flexible Unity JSON payload
    playedAt: new Date()
  });

  // 2. Atomically update relational leaderboard stats in SQLite
  const pointDelta = won ? 25 : -15;
  const coinReward = won ? 50 : 10;

  db.prepare(`
    UPDATE player_stats
    SET rank_points = MAX(0, rank_points + ?),
        wins = wins + ?,
        losses = losses + ?,
        coins = coins + ?
    WHERE user_id = ?
  `).run(pointDelta, won ? 1 : 0, won ? 0 : 1, coinReward, req.user.id);

  res.status(201).json({ message: 'Match recorded', match: matchRecord });
});

// GET /api/game/matches - Fetch match history
router.get('/matches', authenticateJWT, requirePermission('match:read'), async (req, res) => {
  const matches = await matchesDb.findAsync({ playerId: req.user.id });
  res.json(matches);
});

// DELETE /api/game/matches/:id - QA Testers & Admins can purge invalid test matches
router.delete('/matches/:id', authenticateJWT, requirePermission('match:delete'), async (req, res) => {
  const removed = await matchesDb.removeAsync({ _id: req.params.id }, {});
  if (!removed) return res.status(404).json({ message: 'Match not found' });
  res.json({ message: 'Match log deleted' });
});

// POST /api/game/islands - Level Designers (Member 3) upload 3D floating island configs
router.post('/islands', authenticateJWT, requirePermission('island:write'), async (req, res) => {
  const island = await islandsDb.insertAsync({
    ...req.body, // e.g., name, skybox, spawnPoints, windZones, prefabVersion
    createdBy: req.user.username,
    updatedAt: new Date()
  });
  res.status(201).json(island);
});

// GET /api/game/islands - Unity client fetches available floating islands
router.get('/islands', authenticateJWT, requirePermission('match:read'), async (req, res) => {
  const islands = await islandsDb.findAsync({});
  res.json(islands);
});

module.exports = router;
