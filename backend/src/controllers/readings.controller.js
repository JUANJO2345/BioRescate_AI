import {
  getConnectivityStatus,
  getReadingsBySensor,
  ingestReading,
  listTechnicalNotifications,
  resolveTechnicalNotification,
} from '../services/readings.service.js';

export async function postIngestReading(req, res, next) {
  try {
    const result = await ingestReading(req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function getSensorReadings(req, res, next) {
  try {
    const items = await getReadingsBySensor(req.params.sensorId, req.query.limit);
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function getSensorsConnectivity(_req, res, next) {
  try {
    const items = await getConnectivityStatus();
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function getTechnicalNotifications(req, res, next) {
  try {
    const includeResolved = req.query.all === 'true';
    const items = await listTechnicalNotifications({ includeResolved });
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function patchResolveNotification(req, res, next) {
  try {
    const item = await resolveTechnicalNotification(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Notificación técnica no encontrada.' });
    }
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
}
