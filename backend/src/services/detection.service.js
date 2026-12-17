import { query } from '../config/db.js';
import { getActiveThresholdProfile } from './thresholds.service.js';
import { broadcastEvent } from '../realtime/wsHub.js';
import { triggerAutomaticAlert } from './alerts.service.js';

/**
 * Evalúa una lectura válida frente a los umbrales configurados (HU-30) y un modelo IA heurístico
 * de riesgo de ignición en páramo (HU-06 / REQ-F-006).
 */
export function computeIgnitionScore(reading, thresholds) {
  const tempWarn = thresholds?.tempWarningC ?? 20;
  const tempCrit = thresholds?.tempCriticalC ?? 26;
  const humWarn = thresholds?.humidityMinWarningPct ?? 38;
  const humCrit = thresholds?.humidityMinCriticalPct ?? 24;
  const smokeWarn = thresholds?.smokeWarningPpm ?? 45;
  const smokeCrit = thresholds?.smokeCriticalPpm ?? 110;

  const exceeded = [];
  if (reading.temperatureC >= tempCrit) exceeded.push(`Temperatura crítica (${reading.temperatureC}°C >= ${tempCrit}°C)`);
  else if (reading.temperatureC >= tempWarn) exceeded.push(`Temperatura preventiva (${reading.temperatureC}°C >= ${tempWarn}°C)`);

  if (reading.humidityPct <= humCrit) exceeded.push(`Humedad crítica (${reading.humidityPct}% <= ${humCrit}%)`);
  else if (reading.humidityPct <= humWarn) exceeded.push(`Humedad baja (${reading.humidityPct}% <= ${humWarn}%)`);

  if (reading.smokePpm >= smokeCrit) exceeded.push(`Humo crítico (${reading.smokePpm} ppm >= ${smokeCrit} ppm)`);
  else if (reading.smokePpm >= smokeWarn) exceeded.push(`Humo elevado (${reading.smokePpm} ppm >= ${smokeWarn} ppm)`);

  // Normalización heurística ponderada [0..1]
  const tempScore = Math.min(Math.max((reading.temperatureC - (tempWarn - 4)) / Math.max(tempCrit - tempWarn + 6, 1), 0), 1);
  const dryScore = Math.min(Math.max(((humWarn + 8) - reading.humidityPct) / Math.max(humWarn - humCrit + 12, 1), 0), 1);
  const smokeScore = Math.min(Math.max((reading.smokePpm - (smokeWarn * 0.5)) / Math.max(smokeCrit - smokeWarn * 0.5, 1), 0), 1);
  const windScore = Math.min(Math.max(reading.windSpeedKmh / 45, 0), 1);

  const probability = Number(
    Math.min(1, tempScore * 0.34 + dryScore * 0.24 + smokeScore * 0.34 + windScore * 0.08).toFixed(3)
  );

  const criticalHits = [
    reading.temperatureC >= tempCrit,
    reading.humidityPct <= humCrit,
    reading.smokePpm >= smokeCrit,
  ].filter(Boolean).length;

  const detected = criticalHits >= 1 || probability >= 0.72;

  let severity = 'Baja';
  if (criticalHits >= 3 || probability >= 0.88) severity = 'Crítica';
  else if (criticalHits >= 2 || probability >= 0.78) severity = 'Alta';
  else if (detected) severity = 'Media';

  const radiusM =
    severity === 'Crítica'
      ? 480
      : severity === 'Alta'
        ? 340
        : severity === 'Media'
          ? 240
          : 150;

  return {
    detected,
    probability,
    severity,
    radiusM,
    exceeded,
    reason:
      exceeded.length > 0
        ? `${exceeded.join('; ')} | Probabilidad IA ${(probability * 100).toFixed(1)}%`
        : `Patrón IA ${(probability * 100).toFixed(1)}%`,
  };
}

function mapHotspotRow(row) {
  return {
    id: row.id,
    sensorId: row.sensor_id,
    readingId: row.reading_id ? Number(row.reading_id) : null,
    zoneCode: row.zone_code,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    severity: row.severity,
    ignitionProbability: Number(row.ignition_probability),
    estimatedRadiusM: row.estimated_radius_m,
    windSpeedKmh: Number(row.wind_speed_kmh),
    windDirectionDeg: Number(row.wind_direction_deg),
    detectionReason: row.detection_reason,
    status: row.status,
    detectedAt: row.detected_at,
    updatedAt: row.updated_at,
  };
}

export async function evaluateReadingForHotspot({ sensor, reading }) {
  if (!reading?.isValid) {
    return { detected: false, hotspot: null };
  }

  const thresholds = await getActiveThresholdProfile(sensor.zoneCode);
  const assessment = computeIgnitionScore(reading, thresholds);

  if (!assessment.detected) {
    return { detected: false, hotspot: null, assessment };
  }

  const existingRes = await query(
    `SELECT * FROM fire_hotspots
     WHERE sensor_id = $1 AND status = 'activo'
     ORDER BY detected_at DESC LIMIT 1`,
    [sensor.id]
  );

  let hotspot;
  if (existingRes.rows.length > 0) {
    const upd = await query(
      `UPDATE fire_hotspots
       SET reading_id = $1,
           severity = $2,
           ignition_probability = $3,
           estimated_radius_m = $4,
           wind_speed_kmh = $5,
           wind_direction_deg = $6,
           detection_reason = $7,
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        reading.id,
        assessment.severity,
        assessment.probability,
        assessment.radiusM,
        reading.windSpeedKmh,
        reading.windDirectionDeg,
        assessment.reason,
        existingRes.rows[0].id,
      ]
    );
    hotspot = mapHotspotRow(upd.rows[0]);
  } else {
    const ins = await query(
      `INSERT INTO fire_hotspots (
         sensor_id, reading_id, zone_code, latitude, longitude,
         severity, ignition_probability, estimated_radius_m,
         wind_speed_kmh, wind_direction_deg, detection_reason, status
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'activo')
       RETURNING *`,
      [
        sensor.id,
        reading.id,
        sensor.zoneCode,
        sensor.latitude,
        sensor.longitude,
        assessment.severity,
        assessment.probability,
        assessment.radiusM,
        reading.windSpeedKmh,
        reading.windDirectionDeg,
        assessment.reason,
      ]
    );
    hotspot = mapHotspotRow(ins.rows[0]);
  }

  broadcastEvent('HOTSPOT_DETECTED', { hotspot, sensorCode: sensor.code });

  const alertResult = await triggerAutomaticAlert({
    sensor,
    hotspot,
    reading,
    assessment,
    thresholds,
  });

  return {
    detected: true,
    hotspot,
    assessment,
    thresholds,
    alert: alertResult.alert,
    alertGrouped: alertResult.grouped,
  };
}

export async function listHotspots({ status = 'activo' } = {}) {
  const where = status ? 'WHERE status = $1' : '';
  const params = status ? [status] : [];
  const { rows } = await query(
    `SELECT * FROM fire_hotspots ${where} ORDER BY detected_at DESC, id DESC`,
    params
  );
  return rows.map(mapHotspotRow);
}
