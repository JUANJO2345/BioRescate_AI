import { queryAuditLogs, recordAuditLog } from '../services/audit.service.js';

export async function listAuditLogs(req, res, next) {
  try {
    const { action = '', role = '', search = '', limit = 50, offset = 0 } = req.query;
    const result = await queryAuditLogs({
      action: String(action).trim(),
      role: String(role).trim(),
      search: String(search).trim(),
      limit,
      offset,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function blockAuditMutation(req, res, next) {
  try {
    await recordAuditLog({
      req,
      user: req.user,
      action: 'AUDIT_MUTATION_BLOCKED',
      entityType: 'audit_logs',
      entityId: req.params.id || '*',
      details: {
        method: req.method,
        path: req.originalUrl,
        reason: 'Intento de modificación o borrado bloqueado por política de inmutabilidad',
      },
    });

    return res.status(403).json({
      error:
        'Operación prohibida: el log de auditoría es inmutable y no puede editarse ni borrarse (HU-29).',
    });
  } catch (err) {
    return next(err);
  }
}
