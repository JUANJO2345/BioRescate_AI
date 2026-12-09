import {
  countActiveThresholdProfiles,
  createThresholdProfile,
  deleteThresholdProfile,
  getActiveThresholdProfile,
  getThresholdProfileById,
  listThresholdProfiles,
  updateThresholdProfile,
  validateThresholdPayload,
} from '../services/thresholds.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function getAllThresholds(_req, res, next) {
  try {
    const items = await listThresholdProfiles();
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
}

export async function getActiveThreshold(req, res, next) {
  try {
    const profile = await getActiveThresholdProfile(req.query.zoneCode);
    if (!profile) {
      return res.status(404).json({ error: 'No hay perfiles de umbrales activos.' });
    }
    return res.json({ item: profile });
  } catch (err) {
    return next(err);
  }
}

export async function getThresholdById(req, res, next) {
  try {
    const profile = await getThresholdProfileById(req.params.id);
    if (!profile) {
      return res.status(404).json({ error: 'Perfil de umbral no encontrado.' });
    }
    return res.json({ item: profile });
  } catch (err) {
    return next(err);
  }
}

export async function postThreshold(req, res, next) {
  try {
    const validated = validateThresholdPayload(req.body);
    const created = await createThresholdProfile(validated, req.user.id);

    await recordAuditLog({
      req,
      user: req.user,
      action: 'THRESHOLD_CREATED',
      entityType: 'threshold_profile',
      entityId: created.id,
      details: {
        zoneCode: created.zoneCode,
        predictionIntervalMin: created.predictionIntervalMin,
        tempCriticalC: created.tempCriticalC,
        humidityMinCriticalPct: created.humidityMinCriticalPct,
        smokeCriticalPpm: created.smokeCriticalPpm,
      },
    });

    return res.status(201).json({ item: created });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ya existe un perfil con ese código de zona.' });
    }
    return next(err);
  }
}

export async function putThreshold(req, res, next) {
  try {
    const existing = await getThresholdProfileById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Perfil de umbral no encontrado.' });
    }

    const validated = validateThresholdPayload(req.body);
    if (existing.isActive && !validated.isActive) {
      const activeCount = await countActiveThresholdProfiles();
      if (activeCount <= 1) {
        return res.status(400).json({
          error: 'Debe permanecer al menos un perfil de umbrales activo en el sistema.',
        });
      }
    }

    const updated = await updateThresholdProfile(req.params.id, validated, req.user.id);

    await recordAuditLog({
      req,
      user: req.user,
      action: 'THRESHOLDS_UPDATED',
      entityType: 'threshold_profile',
      entityId: updated.id,
      details: {
        zoneCode: updated.zoneCode,
        previous: {
          tempWarningC: existing.tempWarningC,
          tempCriticalC: existing.tempCriticalC,
          humidityMinWarningPct: existing.humidityMinWarningPct,
          humidityMinCriticalPct: existing.humidityMinCriticalPct,
          smokeWarningPpm: existing.smokeWarningPpm,
          smokeCriticalPpm: existing.smokeCriticalPpm,
          predictionIntervalMin: existing.predictionIntervalMin,
        },
        updated: {
          tempWarningC: updated.tempWarningC,
          tempCriticalC: updated.tempCriticalC,
          humidityMinWarningPct: updated.humidityMinWarningPct,
          humidityMinCriticalPct: updated.humidityMinCriticalPct,
          smokeWarningPpm: updated.smokeWarningPpm,
          smokeCriticalPpm: updated.smokeCriticalPpm,
          predictionIntervalMin: updated.predictionIntervalMin,
        },
      },
    });

    return res.json({ item: updated });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ya existe un perfil con ese código de zona.' });
    }
    return next(err);
  }
}

export async function removeThreshold(req, res, next) {
  try {
    const existing = await getThresholdProfileById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Perfil de umbral no encontrado.' });
    }
    if (existing.isActive) {
      const activeCount = await countActiveThresholdProfiles();
      if (activeCount <= 1) {
        return res.status(400).json({
          error: 'No se puede eliminar el único perfil de umbrales activo del sistema.',
        });
      }
    }

    const deleted = await deleteThresholdProfile(req.params.id);

    await recordAuditLog({
      req,
      user: req.user,
      action: 'THRESHOLD_DELETED',
      entityType: 'threshold_profile',
      entityId: deleted.id,
      details: { zoneCode: deleted.zoneCode },
    });

    return res.json({ deleted });
  } catch (err) {
    return next(err);
  }
}
