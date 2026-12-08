import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'No autenticado. Se requiere token Bearer válido (HU-28).',
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      error: 'Token JWT vacío o ausente.',
    });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    req.user = {
      id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
      role: payload.role,
      permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
    };
    return next();
  } catch (err) {
    return res.status(401).json({
      error: 'Sesión inválida o expirada.',
    });
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Sesión no autenticada.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Acceso denegado para el rol "${req.user.role}". Roles autorizados: ${allowedRoles.join(', ')}.`,
      });
    }
    return next();
  };
}

export function authorizePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Sesión no autenticada.' });
    }
    if (!req.user.permissions.includes(permission)) {
      return res.status(403).json({
        error: `Permiso insuficiente (${permission}) para el rol "${req.user.role}".`,
      });
    }
    return next();
  };
}
