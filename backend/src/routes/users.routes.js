import { Router } from 'express';
import { query } from '../config/db.js';
import { ROLES } from '../config/roles.js';
import { authenticateJWT, authorizeRoles } from '../middlewares/auth.middleware.js';
import { hashPassword, validatePasswordStrength } from '../services/password.service.js';
import { recordAuditLog } from '../services/audit.service.js';

const router = Router();

router.use(authenticateJWT, authorizeRoles(ROLES.ADMIN));

router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.email, u.is_active, u.created_at, r.name AS role
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ORDER BY u.id ASC`
    );
    return res.json({ users: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { fullName, email, password, role } = req.body || {};
    if (!fullName || !email || !password || !role) {
      return res.status(400).json({
        error: 'Campos obligatorios: fullName, email, password y role.',
      });
    }
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return res.status(400).json({ error: strength.message });
    }

    const roleRes = await query('SELECT id, name FROM roles WHERE name = $1', [role]);
    if (roleRes.rows.length === 0) {
      return res.status(400).json({ error: `Rol inválido: ${role}` });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await query('SELECT id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese correo electrónico.' });
    }

    const passwordHash = await hashPassword(String(password));
    const { rows } = await query(
      `INSERT INTO users (full_name, email, password_hash, role_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, is_active, created_at`,
      [String(fullName).trim(), normalizedEmail, passwordHash, roleRes.rows[0].id]
    );

    await recordAuditLog({
      req,
      user: req.user,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: rows[0].id,
      details: {
        createdEmail: normalizedEmail,
        assignedRole: roleRes.rows[0].name,
      },
    });

    return res.status(201).json({
      user: {
        ...rows[0],
        role: roleRes.rows[0].name,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
