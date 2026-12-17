import { pool, query } from '../config/db.js';
import { broadcastEvent } from '../realtime/wsHub.js';

const SEVERITY_RANK = { Baja: 1, Media: 2, Alta: 3, Crítica: 4 };

export function mapAlertRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    source: row.source,
    sensorId: row.sensor_id,
    hotspotId: row.hotspot_id,
    zoneCode: row.zone_code,
    title: row.title,
    description: row.description,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    severity: row.severity,
    status: row.status,
    groupedCount: row.grouped_count,
    photoDataUrl: row.photo_data_url,
    clientOfflineId: row.client_offline_id,
    reportedBy: row.reported_by,
    reporterName: row.reporter_name,
    reviewedBy: row.reviewed_by,
    reviewReason: row.review_reason,
    reviewedAt: row.reviewed_at,
    firstDetectedAt: row.first_detected_at,
    lastDetectedAt: row.last_detected_at,
  };
}

/**
 * Genera o agrupa una alerta automática tras detectar un foco (HU-07 / REQ-F-007).
 * Lecturas repetidas del mismo foco dentro de alertCooldownSec se agrupan en la misma alerta activa.
 */
export async function triggerAutomaticAlert({
  sensor,
  hotspot,
  reading,
  assessment,
  thresholds,
}) {
  const cooldownSec = Number(thresholds?.alertCooldownSec || 60);
  const client = await pool.connect();

  let alert;
  let grouped = false;

  try {
    await client.query('BEGIN');

    const pendingRes = await client.query(
      `SELECT * FROM alerts
       WHERE sensor_id = $1
         AND source = 'AUTOMATICA'
         AND status = 'pendiente'
         AND last_detected_at >= NOW() - ($2 * INTERVAL '1 second')
       ORDER BY last_detected_at DESC
       LIMIT 1
       FOR UPDATE`,
      [sensor.id, cooldownSec]
    );

    if (pendingRes.rows.length > 0) {
      const existing = pendingRes.rows[0];
      const nextSeverity =
        (SEVERITY_RANK[assessment.severity] || 1) >
        (SEVERITY_RANK[existing.severity] || 1)
          ? assessment.severity
          : existing.severity;

      const updRes = await client.query(
        `UPDATE alerts
         SET hotspot_id = $1,
             severity = $2,
             description = $3,
             grouped_count = grouped_count + 1,
             last_detected_at = NOW()
         WHERE id = $4
         RETURNING *`,
        [
          hotspot.id,
          nextSeverity,
          `Foco activo en ${sensor.name} (${sensor.code}): ${assessment.reason}`,
          existing.id,
        ]
      );
      alert = mapAlertRow(updRes.rows[0]);
      grouped = true;
    } else {
      const tempCode = `TMP-ALT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const insRes = await client.query(
        `INSERT INTO alerts (
           code, source, sensor_id, hotspot_id, zone_code,
           title, description, latitude, longitude, severity,
           status, grouped_count, reporter_name
         )
         VALUES ($1,'AUTOMATICA',$2,$3,$4,$5,$6,$7,$8,$9,'pendiente',1,'Motor Detección IA')
         RETURNING id`,
        [
          tempCode,
          sensor.id,
          hotspot.id,
          sensor.zoneCode,
          `Alerta automática ${assessment.severity}: ${sensor.name}`,
          `Foco detectado en ${sensor.code} (T=${reading.temperatureC}°C, H=${reading.humidityPct}%, Humo=${reading.smokePpm} ppm): ${assessment.reason}`,
          sensor.latitude,
          sensor.longitude,
          assessment.severity,
        ]
      );
      const alertId = insRes.rows[0].id;
      const finalCode = `ALT-${new Date().getUTCFullYear()}-${String(alertId).padStart(3, '0')}`;
      const updCodeRes = await client.query(
        'UPDATE alerts SET code = $1 WHERE id = $2 RETURNING *',
        [finalCode, alertId]
      );
      alert = mapAlertRow(updCodeRes.rows[0]);
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  broadcastEvent('ALERT_TRIGGERED', {
    alert,
    grouped,
    soundAlertEnabled: thresholds?.soundAlertEnabled !== false,
    visualAlertEnabled: thresholds?.visualAlertEnabled !== false,
  });

  return { alert, grouped };
}

export async function listAlerts({ status = '', source = '' } = {}) {
  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }
  if (source) {
    params.push(source);
    conditions.push(`source = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT * FROM alerts ${where} ORDER BY last_detected_at DESC, id DESC LIMIT 200`,
    params
  );
  return rows.map(mapAlertRow);
}

export async function getAlertById(id) {
  const { rows } = await query('SELECT * FROM alerts WHERE id = $1', [Number(id)]);
  return mapAlertRow(rows[0]);
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function createManualAlert({
  title = '',
  description,
  latitude,
  longitude,
  severity = 'Alta',
  photoDataUrl = null,
  clientOfflineId = null,
  user,
}) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw httpError(400, 'Ubicación GPS inválida: latitud fuera de rango.');
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw httpError(400, 'Ubicación GPS inválida: longitud fuera de rango.');
  }
  if (!description || String(description).trim().length < 5) {
    throw httpError(400, 'La descripción del reporte debe tener al menos 5 caracteres.');
  }
  if (!['Baja', 'Media', 'Alta', 'Crítica'].includes(severity)) {
    throw httpError(400, 'Severidad inválida. Permitidas: Baja, Media, Alta, Crítica.');
  }
  if (photoDataUrl && !String(photoDataUrl).startsWith('data:image/')) {
    throw httpError(400, 'Formato de fotografía inválido (se requiere Data URL de imagen).');
  }

  if (clientOfflineId) {
    const dupRes = await query(
      'SELECT * FROM alerts WHERE client_offline_id = $1 LIMIT 1',
      [String(clientOfflineId).trim()]
    );
    if (dupRes.rows.length > 0) {
      return { alert: mapAlertRow(dupRes.rows[0]), deduplicated: true };
    }
  }

  const resolvedTitle =
    title && String(title).trim()
      ? String(title).trim()
      : `Reporte manual en campo (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

  const client = await pool.connect();
  let alert;
  try {
    await client.query('BEGIN');
    const tempCode = `TMP-MAN-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const ins = await client.query(
      `INSERT INTO alerts (
         code, source, zone_code, title, description,
         latitude, longitude, severity, status, grouped_count,
         photo_data_url, client_offline_id, reported_by, reporter_name
       )
       VALUES ($1,'MANUAL','PARAMO_LOS_NEVADOS',$2,$3,$4,$5,$6,'pendiente',1,$7,$8,$9,$10)
       RETURNING id`,
      [
        tempCode,
        resolvedTitle,
        String(description).trim(),
        lat,
        lng,
        severity,
        photoDataUrl || null,
        clientOfflineId ? String(clientOfflineId).trim() : null,
        user?.id ?? null,
        user?.fullName || user?.email || 'Ciudadano',
      ]
    );
    const id = ins.rows[0].id;
    const finalCode = `ALT-MAN-${new Date().getUTCFullYear()}-${String(id).padStart(3, '0')}`;
    const upd = await client.query(
      'UPDATE alerts SET code = $1 WHERE id = $2 RETURNING *',
      [finalCode, id]
    );
    alert = mapAlertRow(upd.rows[0]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  broadcastEvent('ALERT_TRIGGERED', {
    alert,
    grouped: false,
    soundAlertEnabled: true,
    visualAlertEnabled: true,
  });

  return { alert, deduplicated: false };
}

export async function reviewAlert({ id, decision, reason, user }) {
  if (!['confirmado', 'descartado'].includes(decision)) {
    throw httpError(400, 'Decisión inválida. Use "confirmado" o "descartado".');
  }
  if (!reason || String(reason).trim().length < 5) {
    throw httpError(
      400,
      'El motivo de confirmación o descarte es obligatorio (mínimo 5 caracteres).'
    );
  }

  const client = await pool.connect();
  let updatedAlert;
  try {
    await client.query('BEGIN');
    const curRes = await client.query('SELECT * FROM alerts WHERE id = $1 FOR UPDATE', [
      Number(id),
    ]);
    if (curRes.rows.length === 0) {
      throw httpError(404, 'Alerta no encontrada.');
    }

    const upd = await client.query(
      `UPDATE alerts
       SET status = $1,
           reviewed_by = $2,
           review_reason = $3,
           reviewed_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [decision, user.id, String(reason).trim(), Number(id)]
    );
    updatedAlert = mapAlertRow(upd.rows[0]);

    if (decision === 'descartado' && updatedAlert.hotspotId) {
      await client.query(
        `UPDATE fire_hotspots SET status = 'descartado', updated_at = NOW() WHERE id = $1`,
        [updatedAlert.hotspotId]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  broadcastEvent('ALERT_REVIEWED', { alert: updatedAlert });
  return updatedAlert;
}
