import { queryAuditLogs } from '../services/audit.service.js';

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
