import { query } from '../config/db.js';

export function extractClientIp(req) {
  if (!req) return 'system';
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const rawIp = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(rawIp).replace(/^::ffff:/, '');
}

/**
 * Registra una acción crítica de forma inmutable en audit_logs (HU-29 / REQ-F-029).
 * Exportado para uso transversal en autenticación, umbrales (HU-30), incidentes (HU-26) y alertas (HU-09).
 */
export async function recordAuditLog({
  req = null,
  user = null,
  username = null,
  userRole = null,
  ipAddress = null,
  action,
  entityType,
  entityId = null,
  details = {},
}) {
  const actor = user || req?.user || null;
  const resolvedUsername =
    username || actor?.email || actor?.fullName || 'anonimo';
  const resolvedRole = userRole || actor?.role || 'Sin rol';
  const resolvedIp = ipAddress || extractClientIp(req);
  const resolvedUserId = actor?.id ?? null;

  const { rows } = await query(
    `INSERT INTO audit_logs (user_id, username, user_role, ip_address, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
     RETURNING id, user_id, username, user_role, ip_address, action, entity_type, entity_id, details, created_at`,
    [
      resolvedUserId,
      String(resolvedUsername).slice(0, 120),
      String(resolvedRole).slice(0, 50),
      String(resolvedIp).slice(0, 64),
      String(action).slice(0, 100),
      String(entityType).slice(0, 60),
      entityId !== null && entityId !== undefined ? String(entityId).slice(0, 64) : null,
      JSON.stringify(details || {}),
    ]
  );

  return rows[0];
}

export const auditCriticalAction = recordAuditLog;

export async function queryAuditLogs({
  action = '',
  role = '',
  search = '',
  limit = 50,
  offset = 0,
} = {}) {
  const conditions = [];
  const params = [];

  if (action) {
    params.push(action);
    conditions.push(`action = $${params.length}`);
  }
  if (role) {
    params.push(role);
    conditions.push(`user_role = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(username ILIKE $${params.length} OR action ILIKE $${params.length} OR entity_type ILIKE $${params.length} OR COALESCE(entity_id, '') ILIKE $${params.length} OR details::text ILIKE $${params.length})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  params.push(safeLimit);
  const limitParam = `$${params.length}`;
  params.push(safeOffset);
  const offsetParam = `$${params.length}`;

  const [logsRes, countRes] = await Promise.all([
    query(
      `SELECT id, user_id, username, user_role, ip_address, action, entity_type, entity_id, details, created_at
       FROM audit_logs
       ${whereClause}
       ORDER BY created_at DESC, id DESC
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      params
    ),
    query(
      `SELECT COUNT(*)::int AS total FROM audit_logs ${whereClause}`,
      params.slice(0, params.length - 2)
    ),
  ]);

  return {
    items: logsRes.rows,
    total: countRes.rows[0]?.total || 0,
    limit: safeLimit,
    offset: safeOffset,
  };
}
