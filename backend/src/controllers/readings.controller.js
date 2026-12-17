import {
  getConnectivityStatus,
  getReadingsBySensor,
  ingestReading,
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
