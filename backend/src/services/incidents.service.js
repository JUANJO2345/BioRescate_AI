import { pool, query } from '../config/db.js';

export const INCIDENT_SEVERITIES = Object.freeze(['Baja', 'Media', 'Alta', 'Crítica']);
export const INCIDENT_OPEN_STATUSES = Object.freeze([
  'Abierto',
  'En atención',
  'Escalado',
  'Controlado',
]);
export const INCIDENT_LOG_INPUT_TYPES = Object.freeze([
  'ALERTA',
  'PREDICCION',
  'RUTA',
  'RECURSO',
  'MENSAJE',
]);
export const RESOURCE_TYPES = Object.freeze(['Brigada', 'Dron', 'Vehículo', 'Equipo']);

function httpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  Object.assign(err, extra);
  return err;
}

function mapIncidentRow(row) {
  if (!row) return null;
  const resources = Array.isArray(row.assigned_resources) ? row.assigned_resources : [];
  const activeResourcesCount = resources.filter((r) => r.status === 'Asignado').length;
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    zoneName: row.zone_name,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    severity: row.severity,
    status: row.status,
    escalationLevel: row.escalation_level,
    assignedResources: resources,
    activeResourcesCount,
    originAlertRef: row.origin_alert_ref,
    closureSummary: row.closure_summary,
    openedBy: row.opened_by,
    closedBy: row.closed_by,
    openedAt: row.opened_at,
    updatedAt: row.updated_at,
    closedAt: row.closed_at,
  };
}

function mapLogRow(row) {
  return {
    id: Number(row.id),
    incidentId: row.incident_id,
    eventType: row.event_type,
    description: row.description,
    metadata: row.metadata || {},
    authorId: row.author_id,
    authorName: row.author_name,
    authorRole: row.author_role,
    createdAt: row.created_at,
  };
}

export async function appendIncidentLogEntry({
  client = null,
  incidentId,
  eventType,
  description,
  metadata = {},
  user,
}) {
  const executor = client || { query };
  const { rows } = await executor.query(
    `INSERT INTO incident_logs (
       incident_id, event_type, description, metadata,
       author_id, author_name, author_role
     )
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
     RETURNING *`,
    [
      Number(incidentId),
      eventType,
      String(description).trim(),
      JSON.stringify(metadata || {}),
      user?.id ?? null,
      user?.fullName || user?.email || 'Sistema',
      user?.role || 'Sistema',
    ]
  );
  return mapLogRow(rows[0]);
}

export async function listIncidents({ status = '', severity = '' } = {}) {
  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }
  if (severity) {
    params.push(severity);
    conditions.push(`severity = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT * FROM incidents ${where} ORDER BY opened_at DESC, id DESC`,
    params
  );
  return rows.map(mapIncidentRow);
}

export async function getIncidentById(id) {
  const incRes = await query('SELECT * FROM incidents WHERE id = $1', [Number(id)]);
  if (incRes.rows.length === 0) return null;

  const logsRes = await query(
    `SELECT * FROM incident_logs
     WHERE incident_id = $1
     ORDER BY created_at ASC, id ASC`,
    [Number(id)]
  );

  return {
    incident: mapIncidentRow(incRes.rows[0]),
    logs: logsRes.rows.map(mapLogRow),
  };
}

export async function createIncident({
  title,
  zoneName,
  latitude,
  longitude,
  severity = 'Alta',
  originAlertRef = null,
  resources = [],
  user,
}) {
  if (!title || String(title).trim().length < 5) {
    throw httpError(400, 'El título del incidente debe tener al menos 5 caracteres.');
  }
  if (!zoneName || !String(zoneName).trim()) {
    throw httpError(400, 'El nombre de la zona es obligatorio.');
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw httpError(400, 'La latitud debe estar entre -90 y 90.');
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw httpError(400, 'La longitud debe estar entre -180 y 180.');
  }
  if (!INCIDENT_SEVERITIES.includes(severity)) {
    throw httpError(
      400,
      `Severidad inválida. Permitidas: ${INCIDENT_SEVERITIES.join(', ')}.`
    );
  }

  const normalizedResources = Array.isArray(resources)
    ? resources
        .filter((r) => r && r.name)
        .map((r, idx) => ({
          id: `RES-${Date.now()}-${idx + 1}`,
          type: RESOURCE_TYPES.includes(r.type) ? r.type : 'Brigada',
          name: String(r.name).trim(),
          status: 'Asignado',
          assignedAt: new Date().toISOString(),
        }))
    : [];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const tempCode = `TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const insertRes = await client.query(
      `INSERT INTO incidents (
         code, title, zone_name, latitude, longitude,
         severity, status, escalation_level, assigned_resources,
         origin_alert_ref, opened_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'Abierto', 1, $7::jsonb, $8, $9)
       RETURNING *`,
      [
        tempCode,
        String(title).trim(),
        String(zoneName).trim(),
        lat,
        lng,
        severity,
        JSON.stringify(normalizedResources),
        originAlertRef ? String(originAlertRef).trim() : null,
        user.id,
      ]
    );

    const createdId = insertRes.rows[0].id;
    const finalCode = `INC-${new Date().getUTCFullYear()}-${String(createdId).padStart(3, '0')}`;
    const updatedRes = await client.query(
      'UPDATE incidents SET code = $1 WHERE id = $2 RETURNING *',
      [finalCode, createdId]
    );

    const openingLog = await appendIncidentLogEntry({
      client,
      incidentId: createdId,
      eventType: 'APERTURA',
      description: `Expediente ${finalCode} abierto en ${String(zoneName).trim()} (severidad ${severity}).`,
      metadata: {
        originAlertRef: originAlertRef || null,
        initialResources: normalizedResources.length,
      },
      user,
    });

    await client.query('COMMIT');
    return {
      incident: mapIncidentRow(updatedRes.rows[0]),
      logs: [openingLog],
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateIncidentStatus({
  id,
  status,
  escalationLevel,
  note = '',
  user,
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const curRes = await client.query(
      'SELECT * FROM incidents WHERE id = $1 FOR UPDATE',
      [Number(id)]
    );
    if (curRes.rows.length === 0) {
      throw httpError(404, 'Incidente no encontrado.');
    }
    const current = curRes.rows[0];
    if (current.status === 'Cerrado') {
      throw httpError(409, 'El incidente ya está cerrado y no admite cambios de estado.');
    }

    const nextStatus = status || current.status;
    if (!INCIDENT_OPEN_STATUSES.includes(nextStatus)) {
      throw httpError(
        400,
        `Estado inválido. Para actualizar use: ${INCIDENT_OPEN_STATUSES.join(', ')}. Para cerrar use /close.`
      );
    }

    const nextEscalation =
      escalationLevel === undefined
        ? current.escalation_level
        : Number(escalationLevel);
    if (!Number.isInteger(nextEscalation) || nextEscalation < 1 || nextEscalation > 4) {
      throw httpError(400, 'El nivel de escalamiento debe estar entre 1 y 4.');
    }

    const updRes = await client.query(
      `UPDATE incidents
       SET status = $1, escalation_level = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [nextStatus, nextEscalation, Number(id)]
    );

    const desc =
      note && String(note).trim()
        ? String(note).trim()
        : `Estado actualizado a "${nextStatus}" (Escalamiento nivel ${nextEscalation}).`;

    const logEntry = await appendIncidentLogEntry({
      client,
      incidentId: id,
      eventType: 'ESTADO',
      description: desc,
      metadata: {
        previousStatus: current.status,
        newStatus: nextStatus,
        previousEscalation: current.escalation_level,
        newEscalation: nextEscalation,
      },
      user,
    });

    await client.query('COMMIT');
    return {
      incident: mapIncidentRow(updRes.rows[0]),
      log: logEntry,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function addIncidentLog({
  id,
  eventType,
  description,
  metadata = {},
  user,
}) {
  if (!INCIDENT_LOG_INPUT_TYPES.includes(eventType)) {
    throw httpError(
      400,
      `Tipo de evento inválido. Permitidos: ${INCIDENT_LOG_INPUT_TYPES.join(', ')}.`
    );
  }
  if (!description || !String(description).trim()) {
    throw httpError(400, 'La descripción del evento en bitácora es obligatoria.');
  }

  const incRes = await query('SELECT id, status FROM incidents WHERE id = $1', [Number(id)]);
  if (incRes.rows.length === 0) {
    throw httpError(404, 'Incidente no encontrado.');
  }
  if (incRes.rows[0].status === 'Cerrado') {
    throw httpError(409, 'No se pueden agregar eventos a un incidente cerrado.');
  }

  const log = await appendIncidentLogEntry({
    incidentId: id,
    eventType,
    description,
    metadata,
    user,
  });
  await query('UPDATE incidents SET updated_at = NOW() WHERE id = $1', [Number(id)]);
  return log;
}

export async function assignIncidentResource({ id, type, name, user }) {
  if (!RESOURCE_TYPES.includes(type)) {
    throw httpError(
      400,
      `Tipo de recurso inválido. Permitidos: ${RESOURCE_TYPES.join(', ')}.`
    );
  }
  if (!name || !String(name).trim()) {
    throw httpError(400, 'El nombre o identificador del recurso es obligatorio.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const curRes = await client.query(
      'SELECT * FROM incidents WHERE id = $1 FOR UPDATE',
      [Number(id)]
    );
    if (curRes.rows.length === 0) {
      throw httpError(404, 'Incidente no encontrado.');
    }
    const current = curRes.rows[0];
    if (current.status === 'Cerrado') {
      throw httpError(409, 'No se pueden asignar recursos a un incidente cerrado.');
    }

    const resources = Array.isArray(current.assigned_resources)
      ? [...current.assigned_resources]
      : [];
    const newResource = {
      id: `RES-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type,
      name: String(name).trim(),
      status: 'Asignado',
      assignedAt: new Date().toISOString(),
    };
    resources.push(newResource);

    const updRes = await client.query(
      `UPDATE incidents
       SET assigned_resources = $1::jsonb, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [JSON.stringify(resources), Number(id)]
    );

    const log = await appendIncidentLogEntry({
      client,
      incidentId: id,
      eventType: 'RECURSO',
      description: `Recurso asignado: [${type}] ${newResource.name}.`,
      metadata: { resourceId: newResource.id, action: 'ASSIGN' },
      user,
    });

    await client.query('COMMIT');
    return {
      incident: mapIncidentRow(updRes.rows[0]),
      resource: newResource,
      log,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function releaseIncidentResource({ id, resourceId, user }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const curRes = await client.query(
      'SELECT * FROM incidents WHERE id = $1 FOR UPDATE',
      [Number(id)]
    );
    if (curRes.rows.length === 0) {
      throw httpError(404, 'Incidente no encontrado.');
    }
    const current = curRes.rows[0];
    if (current.status === 'Cerrado') {
      throw httpError(409, 'El incidente ya está cerrado.');
    }

    const resources = Array.isArray(current.assigned_resources)
      ? [...current.assigned_resources]
      : [];
    const targetIdx = resources.findIndex((r) => r.id === resourceId);
    if (targetIdx === -1) {
      throw httpError(404, 'Recurso no encontrado en este incidente.');
    }
    if (resources[targetIdx].status === 'Liberado') {
      throw httpError(400, 'Este recurso ya fue liberado previamente.');
    }

    resources[targetIdx] = {
      ...resources[targetIdx],
      status: 'Liberado',
      releasedAt: new Date().toISOString(),
    };

    const updRes = await client.query(
      `UPDATE incidents
       SET assigned_resources = $1::jsonb, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [JSON.stringify(resources), Number(id)]
    );

    const log = await appendIncidentLogEntry({
      client,
      incidentId: id,
      eventType: 'RECURSO',
      description: `Recurso liberado: [${resources[targetIdx].type}] ${resources[targetIdx].name}.`,
      metadata: { resourceId, action: 'RELEASE' },
      user,
    });

    await client.query('COMMIT');
    return {
      incident: mapIncidentRow(updRes.rows[0]),
      resource: resources[targetIdx],
      log,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closeIncident({
  id,
  closureSummary,
  releaseAllResources = false,
  user,
}) {
  if (!closureSummary || String(closureSummary).trim().length < 5) {
    throw httpError(
      400,
      'Debe registrar un resumen o acta de cierre (mínimo 5 caracteres).'
    );
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const curRes = await client.query(
      'SELECT * FROM incidents WHERE id = $1 FOR UPDATE',
      [Number(id)]
    );
    if (curRes.rows.length === 0) {
      throw httpError(404, 'Incidente no encontrado.');
    }
    const current = curRes.rows[0];
    if (current.status === 'Cerrado') {
      throw httpError(409, 'El incidente ya se encuentra cerrado.');
    }

    const resources = Array.isArray(current.assigned_resources)
      ? [...current.assigned_resources]
      : [];
    const pendingResources = resources.filter((r) => r.status === 'Asignado');

    if (pendingResources.length > 0 && releaseAllResources !== true) {
      await client.query('ROLLBACK');
      throw httpError(
        409,
        `Verificación previa al cierre: quedan ${pendingResources.length} recurso(s) asignado(s) sin liberar.`,
        {
          pendingResources,
          canForceRelease: true,
        }
      );
    }

    let finalResources = resources;
    if (pendingResources.length > 0 && releaseAllResources === true) {
      const nowIso = new Date().toISOString();
      finalResources = resources.map((r) =>
        r.status === 'Asignado' ? { ...r, status: 'Liberado', releasedAt: nowIso } : r
      );
      await appendIncidentLogEntry({
        client,
        incidentId: id,
        eventType: 'RECURSO',
        description: `Liberación automática al cierre de ${pendingResources.length} recurso(s): ${pendingResources.map((r) => r.name).join(', ')}.`,
        metadata: { releasedCount: pendingResources.length, action: 'RELEASE_ON_CLOSE' },
        user,
      });
    }

    const updRes = await client.query(
      `UPDATE incidents
       SET status = 'Cerrado',
           assigned_resources = $1::jsonb,
           closure_summary = $2,
           closed_by = $3,
           closed_at = NOW(),
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [JSON.stringify(finalResources), String(closureSummary).trim(), user.id, Number(id)]
    );

    const closeLog = await appendIncidentLogEntry({
      client,
      incidentId: id,
      eventType: 'CIERRE',
      description: `Incidente cerrado: ${String(closureSummary).trim()}`,
      metadata: { releasedOnClose: pendingResources.length },
      user,
    });

    await client.query('COMMIT');
    return {
      incident: mapIncidentRow(updRes.rows[0]),
      log: closeLog,
    };
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // already rolled back
    }
    throw err;
  } finally {
    client.release();
  }
}
