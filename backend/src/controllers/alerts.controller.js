import {
  createManualAlert,
  getAlertById,
  listAlerts,
} from '../services/alerts.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function getAlerts(req, res, next) {
  try {
    const { status = '', source = '' } = req.query;
    const items = await listAlerts({
      status: String(status).trim(),
      source: String(source).trim(),
    });
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function getAlertDetail(req, res, next) {
  try {
    const item = await getAlertById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Alerta no encontrada.' });
    }
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
}

export async function postManualAlert(req, res, next) {
  try {
    const result = await createManualAlert({
      ...req.body,
      user: req.user,
    });
    if (!result.deduplicated) {
      await recordAuditLog({
        req,
        user: req.user,
        action: 'MANUAL_ALERT_REPORTED',
        entityType: 'alert',
        entityId: result.alert.id,
        details: {
          code: result.alert.code,
          latitude: result.alert.latitude,
          longitude: result.alert.longitude,
          hasPhoto: Boolean(result.alert.photoDataUrl),
        },
      });
    }
    return res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    return next(err);
  }
}
