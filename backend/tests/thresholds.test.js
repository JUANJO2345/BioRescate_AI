import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase, DEFAULT_DEMO_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
let adminToken;
let coordinatorToken;
let citizenToken;
const createdIds = [];

async function loginAs(email) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEFAULT_DEMO_PASSWORD }),
  });
  const data = await res.json();
  return data.token;
}

describe('HU-30 (ST-10 y ST-11): Configuración de umbrales, rangos coherentes y auditoría', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    adminToken = await loginAs('admin@biorescate.co');
    coordinatorToken = await loginAs('coordinador@biorescate.co');
    citizenToken = await loginAs('ciudadano@biorescate.co');
  });

  after(async () => {
    for (const id of createdIds) {
      await pool.query('DELETE FROM threshold_profiles WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('permite consultar perfiles y el perfil activo para detección', async () => {
    const listRes = await fetch(`${baseUrl}/api/thresholds`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.ok(listData.items.length >= 2);

    const activeRes = await fetch(`${baseUrl}/api/thresholds/active?zoneCode=PARAMO_LOS_NEVADOS`, {
      headers: { Authorization: `Bearer ${coordinatorToken}` },
    });
    assert.equal(activeRes.status, 200);
    const activeData = await activeRes.json();
    assert.equal(activeData.item.zoneCode, 'PARAMO_LOS_NEVADOS');
    assert.ok(
      activeData.item.predictionIntervalMin >= 5 &&
        activeData.item.predictionIntervalMin <= 60
    );
  });

  it('crea y actualiza umbrales válidos dejando trazabilidad automática en audit_logs', async () => {
    const uniqueCode = `TEST_ZONA_${Date.now()}`;
    const createRes = await fetch(`${baseUrl}/api/thresholds`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        zoneCode: uniqueCode,
        zoneName: 'Estación Experimental Páramo Norte',
        season: 'Seca',
        tempWarningC: 19,
        tempCriticalC: 25,
        humidityMinWarningPct: 40,
        humidityMinCriticalPct: 22,
        smokeWarningPpm: 40,
        smokeCriticalPpm: 100,
        predictionIntervalMin: 10,
        alertCooldownSec: 60,
      }),
    });
    assert.equal(createRes.status, 201);
    const { item } = await createRes.json();
    createdIds.push(item.id);
    assert.equal(item.zoneCode, uniqueCode);

    const updateRes = await fetch(`${baseUrl}/api/thresholds/${item.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        zoneCode: uniqueCode,
        zoneName: 'Estación Experimental Páramo Norte (Ajustada)',
        season: 'Seca',
        tempWarningC: 21,
        tempCriticalC: 27,
        humidityMinWarningPct: 36,
        humidityMinCriticalPct: 20,
        smokeWarningPpm: 50,
        smokeCriticalPpm: 120,
        predictionIntervalMin: 30,
        alertCooldownSec: 120,
      }),
    });
    assert.equal(updateRes.status, 200);
    const updatedBody = await updateRes.json();
    assert.equal(updatedBody.item.predictionIntervalMin, 30);

    const auditRes = await pool.query(
      `SELECT action, details
       FROM audit_logs
       WHERE entity_type = 'threshold_profile' AND entity_id = $1
       ORDER BY id ASC`,
      [String(item.id)]
    );
    const actions = auditRes.rows.map((r) => r.action);
    assert.ok(actions.includes('THRESHOLD_CREATED'));
    assert.ok(actions.includes('THRESHOLDS_UPDATED'));

    const updateAudit = auditRes.rows.find((r) => r.action === 'THRESHOLDS_UPDATED');
    assert.equal(updateAudit.details.previous.predictionIntervalMin, 10);
    assert.equal(updateAudit.details.updated.predictionIntervalMin, 30);
  });

  it('rechaza con 400 valores incoherentes e intervalos fuera de 5-60 minutos', async () => {
    const basePayload = {
      zoneCode: 'INVALID_TEST',
      zoneName: 'Zona Inválida',
      season: 'Seca',
      tempWarningC: 20,
      tempCriticalC: 26,
      humidityMinWarningPct: 38,
      humidityMinCriticalPct: 24,
      smokeWarningPpm: 45,
      smokeCriticalPpm: 110,
      predictionIntervalMin: 15,
    };

    const invalidCases = [
      { ...basePayload, predictionIntervalMin: 4 },
      { ...basePayload, predictionIntervalMin: 61 },
      { ...basePayload, tempWarningC: 28, tempCriticalC: 25 },
      { ...basePayload, humidityMinWarningPct: 20, humidityMinCriticalPct: 35 },
      { ...basePayload, smokeWarningPpm: -5, smokeCriticalPpm: 100 },
      { ...basePayload, smokeWarningPpm: 120, smokeCriticalPpm: 100 },
    ];

    for (const payload of invalidCases) {
      const res = await fetch(`${baseUrl}/api/thresholds`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 400, `Debió rechazar payload inválido: ${JSON.stringify(payload)}`);
    }
  });

  it('restringe la modificación de umbrales exclusivamente al Administrador (403)', async () => {
    const coordPost = await fetch(`${baseUrl}/api/thresholds`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordinatorToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ zoneCode: 'DENIED', zoneName: 'Denied' }),
    });
    assert.equal(coordPost.status, 403);

    const citGet = await fetch(`${baseUrl}/api/thresholds`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(citGet.status, 403);
  });
});
