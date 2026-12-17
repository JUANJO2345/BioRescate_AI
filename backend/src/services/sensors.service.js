import { query } from '../config/db.js';

export const SENSOR_TYPES = Object.freeze([
  'temperatura',
  'humedad',
  'humo',
  'viento',
  'multivariable',
]);

// Corredor geográfico válido para páramos de Colombia (evita coordenadas irreales o fuera de rango)
export const GEO_BOUNDS = Object.freeze({
  minLat: -4.5,
  maxLat: 13.5,
  minLng: -82.0,
  maxLng: -66.5,
});

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function validateSensorCoordinates(latitude, longitude) {
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw httpError(400, 'Latitud inválida: debe estar entre -90 y 90 grados.');
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw httpError(400, 'Longitud inválida: debe estar entre -180 y 180 grados.');
  }
  if (
    lat < GEO_BOUNDS.minLat ||
    lat > GEO_BOUNDS.maxLat ||
    lng < GEO_BOUNDS.minLng ||
    lng > GEO_BOUNDS.maxLng
  ) {
    throw httpError(
      400,
      `Coordenadas fuera del área geográfica de operación en Colombia (lat ${GEO_BOUNDS.minLat}..${GEO_BOUNDS.maxLat}, lng ${GEO_BOUNDS.minLng}..${GEO_BOUNDS.maxLng}).`
    );
  }
  return { latitude: lat, longitude: lng };
}

export function validateSensorPayload(payload = {}) {
  const code = String(payload.code || '')
    .trim()
    .toUpperCase();
  const name = String(payload.name || '').trim();
  const sensorType = String(payload.sensorType || 'multivariable').trim();
  const zoneCode = String(payload.zoneCode || 'PARAMO_LOS_NEVADOS')
    .trim()
    .toUpperCase();
  const elevationM =
    payload.elevationM === undefined ? 3800 : Number(payload.elevationM);
  const samplingIntervalSec =
    payload.samplingIntervalSec === undefined
      ? 5
      : Number(payload.samplingIntervalSec);

  if (!code || code.length > 40) {
    throw httpError(400, 'El código del sensor es obligatorio (máx. 40 caracteres).');
  }
  if (!name || name.length < 3 || name.length > 120) {
    throw httpError(400, 'El nombre del sensor debe tener entre 3 y 120 caracteres.');
  }
  if (!SENSOR_TYPES.includes(sensorType)) {
    throw httpError(
      400,
      `Tipo de sensor inválido. Permitidos: ${SENSOR_TYPES.join(', ')}.`
    );
  }

  const { latitude, longitude } = validateSensorCoordinates(
    payload.latitude,
    payload.longitude
  );

  if (!Number.isInteger(elevationM) || elevationM < 0 || elevationM > 6000) {
    throw httpError(400, 'La elevación debe ser un entero entre 0 y 6000 msnm.');
  }
  if (
    !Number.isInteger(samplingIntervalSec) ||
    samplingIntervalSec < 1 ||
    samplingIntervalSec > 3600
  ) {
    throw httpError(400, 'El intervalo de muestreo debe estar entre 1 y 3600 segundos.');
  }

  return {
    code,
    name,
    sensorType,
    zoneCode,
    latitude,
    longitude,
    elevationM,
    samplingIntervalSec,
  };
}

function mapSensorRow(row) {
  if (!row) return null;
  const nowMs = Date.now();
  const lastAtMs = row.last_reading_at ? new Date(row.last_reading_at).getTime() : null;
  const delayThresholdMs = (row.sampling_interval_sec || 5) * 3 * 1000;
  const delaySeconds = lastAtMs ? Math.max(0, Math.round((nowMs - lastAtMs) / 1000)) : null;
  const isDelayed =
    Boolean(row.is_active) && lastAtMs !== null && nowMs - lastAtMs > delayThresholdMs;

  return {
    id: row.id,
    code: row.code,
    name: row.name,
    sensorType: row.sensor_type,
    zoneCode: row.zone_code,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    elevationM: row.elevation_m,
    samplingIntervalSec: row.sampling_interval_sec,
    isActive: row.is_active,
    consecutiveAnomalies: row.consecutive_anomalies,
    lastReadingAt: row.last_reading_at,
    lastValidReading: row.last_valid_reading,
    isDelayed,
    delaySeconds,
    connectivityStatus: !row.is_active
      ? 'INACTIVE'
      : lastAtMs === null
        ? 'NO_DATA'
        : isDelayed
          ? 'DELAYED'
          : 'ONLINE',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listSensors({ activeOnly = false } = {}) {
  const where = activeOnly ? 'WHERE is_active = TRUE' : '';
  const { rows } = await query(`SELECT * FROM sensors ${where} ORDER BY id ASC`);
  return rows.map(mapSensorRow);
}

export async function getSensorById(id) {
  const { rows } = await query('SELECT * FROM sensors WHERE id = $1', [Number(id)]);
  return mapSensorRow(rows[0]);
}

export async function getSensorByCode(code) {
  const { rows } = await query('SELECT * FROM sensors WHERE UPPER(code) = UPPER($1)', [
    String(code || '').trim(),
  ]);
  return mapSensorRow(rows[0]);
}

export async function createSensor(payload, userId) {
  const data = validateSensorPayload(payload);
  const { rows } = await query(
    `INSERT INTO sensors (
       code, name, sensor_type, zone_code, latitude, longitude,
       elevation_m, sampling_interval_sec, is_active, created_by
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE,$9)
     RETURNING *`,
    [
      data.code,
      data.name,
      data.sensorType,
      data.zoneCode,
      data.latitude,
      data.longitude,
      data.elevationM,
      data.samplingIntervalSec,
      userId,
    ]
  );
  return mapSensorRow(rows[0]);
}

export async function updateSensor(id, payload) {
  const data = validateSensorPayload(payload);
  const { rows } = await query(
    `UPDATE sensors
     SET code = $1,
         name = $2,
         sensor_type = $3,
         zone_code = $4,
         latitude = $5,
         longitude = $6,
         elevation_m = $7,
         sampling_interval_sec = $8,
         updated_at = NOW()
     WHERE id = $9
     RETURNING *`,
    [
      data.code,
      data.name,
      data.sensorType,
      data.zoneCode,
      data.latitude,
      data.longitude,
      data.elevationM,
      data.samplingIntervalSec,
      Number(id),
    ]
  );
  return mapSensorRow(rows[0]);
}

export async function setSensorActiveStatus(id, isActive) {
  const { rows } = await query(
    `UPDATE sensors
     SET is_active = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [Boolean(isActive), Number(id)]
  );
  return mapSensorRow(rows[0]);
}
