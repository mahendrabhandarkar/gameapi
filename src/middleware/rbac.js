const db = require('../config/sqlite');

const checkPermissionStmt = db.prepare(`
  SELECT 1
  FROM users u
  JOIN role_permissions rp ON u.role_id = rp.role_id
  JOIN permissions p ON rp.permission_id = p.id
  WHERE u.id = ? AND p.slug = ?
`);

const requirePermission = (requiredSlug) => {
  return (req, res, next) => {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Unauthenticated' });
    }

    const allowed = checkPermissionStmt.get(req.user.id, requiredSlug);
    if (!allowed) {
      return res.status(403).json({
        message: `Forbidden: requires '${requiredSlug}' permission`
      });
    }

    next();
  };
};

module.exports = requirePermission;
