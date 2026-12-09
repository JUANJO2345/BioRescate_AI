import {
  createThresholdProfile,
  deleteThresholdProfile,
  getActiveThresholdProfile,
  getThresholdProfileById,
  listThresholdProfiles,
  updateThresholdProfile,
} from '../services/thresholds.service.js';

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
    const created = await createThresholdProfile(req.body, req.user.id);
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
    const updated = await updateThresholdProfile(req.params.id, req.body, req.user.id);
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
    const deleted = await deleteThresholdProfile(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Perfil de umbral no encontrado.' });
    }
    return res.json({ deleted });
  } catch (err) {
    return next(err);
  }
}
