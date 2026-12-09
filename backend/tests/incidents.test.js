import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase, DEFAULT_DEMO_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
let coordToken;
let analystToken;
let citizenToken;
const createdIncidentIds = [];

async function loginAs(email) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEFAULT_DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

describe('HU-26 (ST-13, ST-14, ST-15): Expediente de incidentes, bitácora y control de recursos', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    coordToken = await loginAs('coordinador@biorescate.co');
    analystToken = await loginAs('analista@biorescate.co');
    citizenToken = await loginAs('ciudadano@biorescate.co');
  });

  after(async () => {
    for (const id of createdIncidentIds) {
      await pool.query('DELETE FROM incidents WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('abre incidente, registra eventos cronológicos en bitácora y audita en audit_logs', async () => {
    const createRes = await fetch(`${baseUrl}/api/incidents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Prueba foco térmico sector El Cisne',
        zoneName: 'Sector El Cisne',
        latitude: 4.8412,
        longitude: -75.3671,
        severity: 'Alta',
        originAlertRef: 'ALT-TEST-901',
        resources: [{ type: 'Brigada', name: 'Brigada Test Alpha' }],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const incId = created.incident.id;
    createdIncidentIds.push(incId);
    assert.equal(created.incident.status, 'Abierto');
    assert.equal(created.logs[0].eventType, 'APERTURA');

    // Escalamiento y cambio de estado
    const statusRes = await fetch(`${baseUrl}/api/incidents/${incId}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'Escalado', escalationLevel: 3 }),
    });
    assert.equal(statusRes.status, 200);
    assert.equal((await statusRes.json()).incident.escalationLevel, 3);

    // Eventos cronológicos (ALERTA, PREDICCION, RUTA, MENSAJE)
    for (const [eventType, description] of [
      ['ALERTA', 'Sensor S-12 reporta 31 °C'],
      ['PREDICCION', 'Propagación estimada 1.2 km/h NE'],
      ['RUTA', 'Ruta óptima calculada por sendero sur'],
      ['MENSAJE', 'Brigada confirma línea cortafuegos'],
    ]) {
      const logRes = await fetch(`${baseUrl}/api/incidents/${incId}/logs`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${coordToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ eventType, description }),
      });
      assert.equal(logRes.status, 201);
    }

    const detailRes = await fetch(`${baseUrl}/api/incidents/${incId}`, {
      headers: { Authorization: `Bearer ${analystToken}` },
    });
    assert.equal(detailRes.status, 200);
    const detail = await detailRes.json();
    const types = detail.logs.map((l) => l.eventType);
    assert.deepEqual(types, ['APERTURA', 'ESTADO', 'ALERTA', 'PREDICCION', 'RUTA', 'MENSAJE']);

    const auditRes = await pool.query(
      `SELECT action FROM audit_logs WHERE entity_type = 'incident' AND entity_id = $1`,
      [String(incId)]
    );
    assert.ok(auditRes.rows.some((r) => r.action === 'INCIDENT_CREATED'));
    assert.ok(auditRes.rows.some((r) => r.action === 'INCIDENT_UPDATED'));
  });

  it('verifica y bloquea el cierre (409) si hay recursos sin liberar, y permite cerrar tras liberarlos', async () => {
    const createRes = await fetch(`${baseUrl}/api/incidents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Incidente con verificación de recursos al cierre',
        zoneName: 'Laguna Verde',
        latitude: 4.81,
        longitude: -75.39,
        severity: 'Media',
        resources: [{ type: 'Dron', name: 'UAV-Verificador-01' }],
      }),
    });
    const created = await createRes.json();
    const incId = created.incident.id;
    const resourceId = created.incident.assignedResources[0].id;
    createdIncidentIds.push(incId);

    // Intento de cierre con recurso aún asignado -> 409 Conflict
    const blockedClose = await fetch(`${baseUrl}/api/incidents/${incId}/close`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ closureSummary: 'Intento prematuro' }),
    });
    assert.equal(blockedClose.status, 409);
    const blockedBody = await blockedClose.json();
    assert.equal(blockedBody.pendingResources.length, 1);

    // Liberar recurso
    const relRes = await fetch(
      `${baseUrl}/api/incidents/${incId}/resources/${resourceId}/release`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${coordToken}` },
      }
    );
    assert.equal(relRes.status, 200);

    // Ahora sí permite cerrar
    const okClose = await fetch(`${baseUrl}/api/incidents/${incId}/close`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        closureSummary: 'Emergencia controlada y puntos calientes liquidados.',
      }),
    });
    assert.equal(okClose.status, 200);
    const closedData = await okClose.json();
    assert.equal(closedData.incident.status, 'Cerrado');

    // No admite nuevos eventos tras cierre (409)
    const afterCloseLog = await fetch(`${baseUrl}/api/incidents/${incId}/logs`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ eventType: 'MENSAJE', description: 'Tardío' }),
    });
    assert.equal(afterCloseLog.status, 409);
  });

  it('aplica restricciones RBAC por rol en expedientes de incidentes', async () => {
    const citList = await fetch(`${baseUrl}/api/incidents`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(citList.status, 403);

    const analystCreate = await fetch(`${baseUrl}/api/incidents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${analystToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'No autorizado analista',
        zoneName: 'Zona X',
        latitude: 4.8,
        longitude: -75.4,
      }),
    });
    assert.equal(analystCreate.status, 403);
  });
});
