const express = require('express');
const itemsDb = require('../config/nedb');
const authenticateJWT = require('../middleware/auth');
const authorizeRoles = require('../middleware/rbac');

const router = express.Router();

// Any authenticated user ('user' or 'admin') can read items
router.get('/', authenticateJWT, async (req, res) => {
  const docs = await itemsDb.findAsync({});
  res.json(docs);
});

// Only 'admin' or 'editor' roles can create items
router.post('/', authenticateJWT, authorizeRoles('admin', 'editor'), async (req, res) => {
  const newDoc = await itemsDb.insertAsync({
    ...req.body,
    createdBy: req.user.username,
    createdAt: new Date()
  });
  res.status(201).json(newDoc);
});

// Only 'admin' can delete items
router.delete('/:id', authenticateJWT, authorizeRoles('admin'), async (req, res) => {
  const numRemoved = await itemsDb.removeAsync({ _id: req.params.id }, {});
  if (numRemoved === 0) return res.status(404).json({ message: 'Item not found' });
  res.json({ message: 'Deleted successfully' });
});

module.exports = router;
