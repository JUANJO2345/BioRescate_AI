import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { verifyPassword } from '../services/password.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({
        error: 'Debe ingresar correo electrónico y contraseña.',
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.email, u.password_hash, u.is_active,
              r.name AS role_name, r.permissions
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE LOWER(u.email) = $1`,
      [normalizedEmail]
    );

    const user = rows[0];
    if (!user) {
      await recordAuditLog({
        req,
        username: normalizedEmail,
        userRole: 'Desconocido',
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'auth',
        details: { reason: 'Usuario no encontrado' },
      });
      return res.status(401).json({ error: 'Credenciales inválidas.' });
    }
    if (!user.is_active) {
      await recordAuditLog({
        req,
        user: { id: user.id, email: user.email, role: user.role_name },
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'auth',
        entityId: user.id,
        details: { reason: 'Usuario inactivo' },
      });
      return res.status(403).json({ error: 'Usuario desactivado. Contacte al Administrador.' });
    }

    const validPassword = await verifyPassword(String(password), user.password_hash);
    if (!validPassword) {
      await recordAuditLog({
        req,
        user: { id: user.id, email: user.email, role: user.role_name },
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'auth',
        entityId: user.id,
        details: { reason: 'Contraseña incorrecta' },
      });
      return res.status(401).json({ error: 'Credenciales inválidas.' });
    }

    const permissions = Array.isArray(user.permissions) ? user.permissions : [];
    const token = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role_name,
        permissions,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    await recordAuditLog({
      req,
      user: { id: user.id, email: user.email, role: user.role_name },
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'auth',
      entityId: user.id,
      details: { email: user.email },
    });

    return res.json({
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role_name,
        permissions,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res) {
  return res.json({ user: req.user });
}

export async function listRoles(_req, res, next) {
  try {
    const { rows } = await query(
      'SELECT id, name, description, permissions FROM roles ORDER BY id ASC'
    );
    return res.json({ roles: rows });
  } catch (err) {
    return next(err);
  }
}
