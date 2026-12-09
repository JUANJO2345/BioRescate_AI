import { query } from '../config/db.js';

export const VALID_SEASONS = Object.freeze(['Seca', 'Transición', 'Lluvias']);

function createValidationError(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

export function validateThresholdPayload(payload = {}) {
  const zoneCode = String(payload.zoneCode || '')
    .trim()
    .toUpperCase();
  const zoneName = String(payload.zoneName || '').trim();
  const season = String(payload.season || 'Seca').trim();

  if (!zoneCode || zoneCode.length > 50) {
    throw createValidationError('El código de zona/estación (zoneCode) es obligatorio.');
  }
  if (!zoneName || zoneName.length > 120) {
    throw createValidationError('El nombre de la zona/estación (zoneName) es obligatorio.');
  }
  if (!VALID_SEASONS.includes(season)) {
    throw createValidationError(
      `Temporada inválida. Valores permitidos: ${VALID_SEASONS.join(', ')}.`
    );
  }

  const tempWarningC = Number(payload.tempWarningC);
  const tempCriticalC = Number(payload.tempCriticalC);
  const humidityMinWarningPct = Number(payload.humidityMinWarningPct);
  const humidityMinCriticalPct = Number(payload.humidityMinCriticalPct);
  const smokeWarningPpm = Number(payload.smokeWarningPpm);
  const smokeCriticalPpm = Number(payload.smokeCriticalPpm);
  const predictionIntervalMin = Number(payload.predictionIntervalMin);
  const alertCooldownSec =
    payload.alertCooldownSec === undefined ? 60 : Number(payload.alertCooldownSec);

  if (
    !Number.isFinite(tempWarningC) ||
    !Number.isFinite(tempCriticalC) ||
    tempWarningC < -5 ||
    tempCriticalC > 85
  ) {
    throw createValidationError(
      'Los umbrales de temperatura deben estar entre -5 °C y 85 °C.'
    );
  }
  if (tempWarningC >= tempCriticalC) {
    throw createValidationError(
      'Rango incoherente: la temperatura preventiva debe ser menor que la temperatura crítica.'
    );
  }

  if (
    !Number.isFinite(humidityMinWarningPct) ||
    !Number.isFinite(humidityMinCriticalPct) ||
    humidityMinCriticalPct < 5 ||
    humidityMinWarningPct > 95
  ) {
    throw createValidationError(
      'Los umbrales de humedad mínima deben estar entre 5 % y 95 %.'
    );
  }
  if (humidityMinCriticalPct >= humidityMinWarningPct) {
    throw createValidationError(
      'Rango incoherente: la humedad crítica (más seca) debe ser menor que la humedad preventiva.'
    );
  }

  if (
    !Number.isFinite(smokeWarningPpm) ||
    !Number.isFinite(smokeCriticalPpm) ||
    smokeWarningPpm < 5 ||
    smokeCriticalPpm > 5000
  ) {
    throw createValidationError(
      'Los umbrales de humo deben estar entre 5 ppm y 5000 ppm.'
    );
  }
  if (smokeWarningPpm >= smokeCriticalPpm) {
    throw createValidationError(
      'Rango incoherente: el umbral preventivo de humo debe ser menor que el umbral crítico.'
    );
  }

  if (
    !Number.isInteger(predictionIntervalMin) ||
    predictionIntervalMin < 5 ||
    predictionIntervalMin > 60
  ) {
    throw createValidationError(
      'El intervalo de actualización de predicción debe ser un entero entre 5 y 60 minutos (HU-30).'
    );
  }

  if (
    !Number.isInteger(alertCooldownSec) ||
    alertCooldownSec < 10 ||
    alertCooldownSec > 600
  ) {
    throw createValidationError(
      'El tiempo de agrupación/cooldown de alertas debe ser un entero entre 10 y 600 segundos.'
    );
  }

  return {
    zoneCode,
    zoneName,
    season,
    tempWarningC,
    tempCriticalC,
    humidityMinWarningPct,
    humidityMinCriticalPct,
    smokeWarningPpm,
    smokeCriticalPpm,
    predictionIntervalMin,
    alertCooldownSec,
    soundAlertEnabled: payload.soundAlertEnabled !== false,
    visualAlertEnabled: payload.visualAlertEnabled !== false,
    isActive: payload.isActive !== false,
  };
}

export async function countActiveThresholdProfiles() {
  const { rows } = await query(
    'SELECT COUNT(*)::int AS total FROM threshold_profiles WHERE is_active = TRUE'
  );
  return rows[0]?.total || 0;
}

const SELECT_FIELDS = `
  id,
  zone_code AS "zoneCode",
  zone_name AS "zoneName",
  season,
  temp_warning_c::float AS "tempWarningC",
  temp_critical_c::float AS "tempCriticalC",
  humidity_min_warning_pct::float AS "humidityMinWarningPct",
  humidity_min_critical_pct::float AS "humidityMinCriticalPct",
  smoke_warning_ppm::float AS "smokeWarningPpm",
  smoke_critical_ppm::float AS "smokeCriticalPpm",
  prediction_interval_min AS "predictionIntervalMin",
  alert_cooldown_sec AS "alertCooldownSec",
  sound_alert_enabled AS "soundAlertEnabled",
  visual_alert_enabled AS "visualAlertEnabled",
  is_active AS "isActive",
  updated_by AS "updatedBy",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export async function listThresholdProfiles() {
  const { rows } = await query(
    `SELECT ${SELECT_FIELDS}
     FROM threshold_profiles
     ORDER BY is_active DESC, id ASC`
  );
  return rows;
}

/**
 * Obtiene el perfil activo para una estación/zona o el perfil activo principal.
 * Exportado también para consumo directo del motor de detección (HU-06).
 */
export async function getActiveThresholdProfile(zoneCode = null) {
  if (zoneCode) {
    const byZone = await query(
      `SELECT ${SELECT_FIELDS}
       FROM threshold_profiles
       WHERE zone_code = $1 AND is_active = TRUE
       LIMIT 1`,
      [String(zoneCode).trim().toUpperCase()]
    );
    if (byZone.rows.length > 0) return byZone.rows[0];
  }

  const { rows } = await query(
    `SELECT ${SELECT_FIELDS}
     FROM threshold_profiles
     WHERE is_active = TRUE
     ORDER BY id ASC
     LIMIT 1`
  );
  return rows[0] || null;
}

export async function getThresholdProfileById(id) {
  const { rows } = await query(
    `SELECT ${SELECT_FIELDS}
     FROM threshold_profiles
     WHERE id = $1`,
    [Number(id)]
  );
  return rows[0] || null;
}

export async function createThresholdProfile(data, userId = null) {
  const { rows } = await query(
    `INSERT INTO threshold_profiles (
       zone_code, zone_name, season,
       temp_warning_c, temp_critical_c,
       humidity_min_warning_pct, humidity_min_critical_pct,
       smoke_warning_ppm, smoke_critical_ppm,
       prediction_interval_min, alert_cooldown_sec,
       sound_alert_enabled, visual_alert_enabled,
       is_active, updated_by
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     RETURNING ${SELECT_FIELDS}`,
    [
      data.zoneCode,
      data.zoneName,
      data.season,
      data.tempWarningC,
      data.tempCriticalC,
      data.humidityMinWarningPct,
      data.humidityMinCriticalPct,
      data.smokeWarningPpm,
      data.smokeCriticalPpm,
      data.predictionIntervalMin,
      data.alertCooldownSec,
      data.soundAlertEnabled,
      data.visualAlertEnabled,
      data.isActive,
      userId,
    ]
  );
  return rows[0];
}

export async function updateThresholdProfile(id, data, userId = null) {
  const { rows } = await query(
    `UPDATE threshold_profiles
     SET zone_code = $1,
         zone_name = $2,
         season = $3,
         temp_warning_c = $4,
         temp_critical_c = $5,
         humidity_min_warning_pct = $6,
         humidity_min_critical_pct = $7,
         smoke_warning_ppm = $8,
         smoke_critical_ppm = $9,
         prediction_interval_min = $10,
         alert_cooldown_sec = $11,
         sound_alert_enabled = $12,
         visual_alert_enabled = $13,
         is_active = $14,
         updated_by = $15,
         updated_at = NOW()
     WHERE id = $16
     RETURNING ${SELECT_FIELDS}`,
    [
      data.zoneCode,
      data.zoneName,
      data.season,
      data.tempWarningC,
      data.tempCriticalC,
      data.humidityMinWarningPct,
      data.humidityMinCriticalPct,
      data.smokeWarningPpm,
      data.smokeCriticalPpm,
      data.predictionIntervalMin,
      data.alertCooldownSec,
      data.soundAlertEnabled,
      data.visualAlertEnabled,
      data.isActive,
      userId,
      Number(id),
    ]
  );
  return rows[0] || null;
}

export async function deleteThresholdProfile(id) {
  const { rows } = await query(
    `DELETE FROM threshold_profiles
     WHERE id = $1
     RETURNING ${SELECT_FIELDS}`,
    [Number(id)]
  );
  return rows[0] || null;
}
