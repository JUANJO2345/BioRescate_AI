import { query } from '../config/db.js';
import { broadcastEvent } from '../realtime/wsHub.js';
import { listSensors } from './sensors.service.js';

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

  const insertRes = await query(
    `INSERT INTO sensor_readings (
       sensor_id, protocol, temperature_c, humidity_pct, smoke_ppm,
       wind_speed_kmh, wind_direction_deg, is_valid, anomaly_reasons, recorded_at
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,'[]'::jsonb,$8)
     RETURNING *`,
    [
      sensor.id,
      normalizedProtocol,
      numericFields.temperatureC,
      numericFields.humidityPct,
      numericFields.smokePpm,
      numericFields.windSpeedKmh,
      numericFields.windDirectionDeg,
      timestamp.toISOString(),
    ]
  );

  const reading = mapReadingRow(insertRes.rows[0]);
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

  return {
    sensor: {
      id: sensor.id,
      code: sensor.code,
      name: sensor.name,
      zoneCode: sensor.zone_code,
    },
    reading,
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
