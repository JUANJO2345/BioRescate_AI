import { query } from '../config/db.js';
import { broadcastEvent } from '../realtime/wsHub.js';
import { listSensors } from './sensors.service.js';
import { validatePhysicalReading } from './readingValidator.service.js';
import { recordAuditLog } from './audit.service.js';
import { evaluateReadingForHotspot } from './detection.service.js';

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function mapReadingRow(row) {
  return {
    id: Number(row.id),
    sensorId: row.sensor_id,
    protocol: row.protocol,
    temperatureC: Number(row.temperature_c),
    humidityPct: Number(row.humidity_pct),
    smokePpm: Number(row.smoke_ppm),
    windSpeedKmh: Number(row.wind_speed_kmh),
    windDirectionDeg: Number(row.wind_direction_deg),
    isValid: row.is_valid,
    anomalyReasons: row.anomaly_reasons || [],
    recordedAt: row.recorded_at,
  };
}

function mapNotificationRow(row) {
  return {
    id: row.id,
    sensorId: row.sensor_id,
    sensorCode: row.sensor_code,
    severity: row.severity,
    message: row.message,
    consecutiveCount: row.consecutive_count,
    isResolved: row.is_resolved,
    createdAt: row.created_at,
  };
}

export async function ingestReading(payload = {}) {
  const {
    sensorId,
    sensorCode,
    protocol = 'HTTPS',
    temperatureC,
    humidityPct,
    smokePpm,
    windSpeedKmh,
    windDirectionDeg = 0,
    recordedAt = null,
  } = payload;

  if (!sensorId && !sensorCode) {
    throw httpError(400, 'Debe especificar sensorId o sensorCode.');
  }

  const normalizedProtocol = String(protocol).toUpperCase();
  if (!['HTTPS', 'MQTT'].includes(normalizedProtocol)) {
    throw httpError(400, 'Protocolo inválido. Permitidos: HTTPS, MQTT.');
  }

  const numericFields = {
    temperatureC: Number(temperatureC),
    humidityPct: Number(humidityPct),
    smokePpm: Number(smokePpm),
    windSpeedKmh: Number(windSpeedKmh),
    windDirectionDeg: Number(windDirectionDeg),
  };

  for (const [field, value] of Object.entries(numericFields)) {
    if (!Number.isFinite(value)) {
      throw httpError(400, `El campo numérico ${field} es obligatorio.`);
    }
  }

  const sensorRes = sensorId
    ? await query('SELECT * FROM sensors WHERE id = $1', [Number(sensorId)])
    : await query('SELECT * FROM sensors WHERE UPPER(code) = UPPER($1)', [
        String(sensorCode).trim(),
      ]);

  if (sensorRes.rows.length === 0) {
    throw httpError(404, 'Sensor no encontrado en el inventario.');
  }

  const sensor = sensorRes.rows[0];
  if (!sensor.is_active) {
    throw httpError(
      409,
      `Sensor ${sensor.code} desactivado: no procesa nuevas lecturas (HU-01).`
    );
  }

  const timestamp = recordedAt ? new Date(recordedAt) : new Date();
  if (Number.isNaN(timestamp.getTime())) {
    throw httpError(400, 'Marca de tiempo recordedAt inválida.');
  }

  // HU-05: Validación física antes de actualizar última lectura válida o ejecutar detección
  const validation = validatePhysicalReading(numericFields);

  const insertRes = await query(
    `INSERT INTO sensor_readings (
       sensor_id, protocol, temperature_c, humidity_pct, smoke_ppm,
       wind_speed_kmh, wind_direction_deg, is_valid, anomaly_reasons, recorded_at
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10)
     RETURNING *`,
    [
      sensor.id,
      normalizedProtocol,
      numericFields.temperatureC,
      numericFields.humidityPct,
      numericFields.smokePpm,
      numericFields.windSpeedKmh,
      numericFields.windDirectionDeg,
      validation.isValid,
      JSON.stringify(validation.reasons),
      timestamp.toISOString(),
    ]
  );

  const reading = mapReadingRow(insertRes.rows[0]);
  let technicalNotification = null;
  let detectionResult = { detected: false, hotspot: null };

  if (validation.isValid) {
    const snapshot = {
      readingId: reading.id,
      temperatureC: reading.temperatureC,
      humidityPct: reading.humidityPct,
      smokePpm: reading.smokePpm,
      windSpeedKmh: reading.windSpeedKmh,
      windDirectionDeg: reading.windDirectionDeg,
      protocol: reading.protocol,
      recordedAt: reading.recordedAt,
    };

    await query(
      `UPDATE sensors
       SET last_reading_at = $1,
           last_valid_reading = $2::jsonb,
           consecutive_anomalies = 0,
           updated_at = NOW()
       WHERE id = $3`,
      [reading.recordedAt, JSON.stringify(snapshot), sensor.id]
    );

    broadcastEvent('SENSOR_READING', {
      sensorId: sensor.id,
      sensorCode: sensor.code,
      sensorName: sensor.name,
      zoneCode: sensor.zone_code,
      latitude: Number(sensor.latitude),
      longitude: Number(sensor.longitude),
      reading,
    });

    detectionResult = await evaluateReadingForHotspot({
      sensor: {
        id: sensor.id,
        code: sensor.code,
        name: sensor.name,
        zoneCode: sensor.zone_code,
        latitude: Number(sensor.latitude),
        longitude: Number(sensor.longitude),
      },
      reading,
    });
  } else {
    const nextConsecutive = (sensor.consecutive_anomalies || 0) + 1;
    await query(
      `UPDATE sensors
       SET consecutive_anomalies = $1,
           updated_at = NOW()
       WHERE id = $2`,
      [nextConsecutive, sensor.id]
    );

    if (nextConsecutive >= 3) {
      const msg = `Sensor ${sensor.code} presenta ${nextConsecutive} lecturas anómalas consecutivas (${validation.reasons.join('; ')}). Requiere revisión técnica.`;
      const notifRes = await query(
        `INSERT INTO technical_notifications (
           sensor_id, sensor_code, severity, message, consecutive_count
         )
         VALUES ($1, $2, 'Alta', $3, $4)
         RETURNING *`,
        [sensor.id, sensor.code, msg, nextConsecutive]
      );
      technicalNotification = mapNotificationRow(notifRes.rows[0]);

      broadcastEvent('TECH_NOTIFICATION', technicalNotification);
      await recordAuditLog({
        username: 'system-validator',
        userRole: 'Sistema',
        ipAddress: 'internal',
        action: 'SENSOR_CONSECUTIVE_ANOMALIES',
        entityType: 'sensor',
        entityId: sensor.id,
        details: {
          sensorCode: sensor.code,
          consecutiveCount: nextConsecutive,
          reasons: validation.reasons,
        },
      });
    }
  }

  return {
    sensor: {
      id: sensor.id,
      code: sensor.code,
      name: sensor.name,
      zoneCode: sensor.zone_code,
    },
    reading,
    shouldRunDetection: validation.isValid,
    technicalNotification,
    hotspot: detectionResult.hotspot || null,
    detectionTriggered: Boolean(detectionResult.detected),
    alert: detectionResult.alert || null,
    alertGrouped: Boolean(detectionResult.alertGrouped),
  };
}

export async function getReadingsBySensor(sensorId, limit = 50) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 500);
  const { rows } = await query(
    `SELECT * FROM sensor_readings
     WHERE sensor_id = $1
     ORDER BY recorded_at DESC, id DESC
     LIMIT $2`,
    [Number(sensorId), safeLimit]
  );
  return rows.map(mapReadingRow);
}

export async function getConnectivityStatus() {
  const sensors = await listSensors();
  return sensors.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    isActive: s.isActive,
    connectivityStatus: s.connectivityStatus,
    isDelayed: s.isDelayed,
    delaySeconds: s.delaySeconds,
    lastReadingAt: s.lastReadingAt,
    lastValidReading: s.lastValidReading,
  }));
}

export async function listTechnicalNotifications({ includeResolved = false } = {}) {
  const where = includeResolved ? '' : 'WHERE is_resolved = FALSE';
  const { rows } = await query(
    `SELECT * FROM technical_notifications ${where} ORDER BY created_at DESC, id DESC LIMIT 50`
  );
  return rows.map(mapNotificationRow);
}

export async function resolveTechnicalNotification(id) {
  const { rows } = await query(
    `UPDATE technical_notifications
     SET is_resolved = TRUE
     WHERE id = $1
     RETURNING *`,
    [Number(id)]
  );
  return rows[0] ? mapNotificationRow(rows[0]) : null;
}
