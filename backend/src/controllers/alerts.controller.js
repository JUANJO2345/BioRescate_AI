import { getAlertById, listAlerts } from '../services/alerts.service.js';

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
