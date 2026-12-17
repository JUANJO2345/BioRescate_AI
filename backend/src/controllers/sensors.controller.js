import {
  createSensor,
  getSensorById,
  listSensors,
  setSensorActiveStatus,
  updateSensor,
} from '../services/sensors.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function getSensors(req, res, next) {
  try {
    const activeOnly = req.query.active === 'true';
    const items = await listSensors({ activeOnly });
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function getSensorDetail(req, res, next) {
  try {
    const item = await getSensorById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Sensor no encontrado.' });
    }
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
}

export async function postSensor(req, res, next) {
  try {
    const item = await createSensor(req.body, req.user.id);
    await recordAuditLog({
      req,
      user: req.user,
      action: 'SENSOR_CREATED',
      entityType: 'sensor',
      entityId: item.id,
      details: {
        code: item.code,
        latitude: item.latitude,
        longitude: item.longitude,
        sensorType: item.sensorType,
      },
    });
    return res.status(201).json({ item });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ya existe un sensor con ese código.' });
    }
    return next(err);
  }
}

export async function putSensor(req, res, next) {
  try {
    const existing = await getSensorById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Sensor no encontrado.' });
    }
    const item = await updateSensor(req.params.id, req.body);
    await recordAuditLog({
      req,
      user: req.user,
      action: 'SENSOR_UPDATED',
      entityType: 'sensor',
      entityId: item.id,
      details: {
        code: item.code,
        latitude: item.latitude,
        longitude: item.longitude,
      },
    });
    return res.json({ item });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ya existe un sensor con ese código.' });
    }
    return next(err);
  }
}

export async function patchSensorStatus(req, res, next) {
  try {
    const existing = await getSensorById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Sensor no encontrado.' });
    }
    if (typeof req.body?.isActive !== 'boolean') {
      return res.status(400).json({ error: 'El campo booleano isActive es obligatorio.' });
    }
    const item = await setSensorActiveStatus(req.params.id, req.body.isActive);
    await recordAuditLog({
      req,
      user: req.user,
      action: item.isActive ? 'SENSOR_ACTIVATED' : 'SENSOR_DEACTIVATED',
      entityType: 'sensor',
      entityId: item.id,
      details: { code: item.code, isActive: item.isActive },
    });
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
}
