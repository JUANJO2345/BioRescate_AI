import { query } from '../config/db.js';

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
