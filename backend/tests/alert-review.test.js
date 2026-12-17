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
let citizenToken;
const createdAlertIds = [];

async function loginAs(email) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEFAULT_DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

describe('HU-09 (ST-39..ST-40): Confirmar o descartar alertas con motivo obligatorio y auditoría', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    coordToken = await loginAs('coordinador@biorescate.co');
    citizenToken = await loginAs('ciudadano@biorescate.co');
  });

  after(async () => {
    for (const id of createdAlertIds) {
      await pool.query('DELETE FROM alerts WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('exige motivo obligatorio (400) y registra confirmación/descarte inmutable en audit_logs', async () => {
    const manualRes = await fetch(`${baseUrl}/api/alerts/manual`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${citizenToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Alerta para revisión HU-09',
        description: 'Posible humo en zona occidental.',
        latitude: 4.86,
        longitude: -75.37,
      }),
    }).then((r) => r.json());
    const alertId = manualRes.alert.id;
    createdAlertIds.push(alertId);

    // Sin motivo -> 400
    const emptyReasonRes = await fetch(`${baseUrl}/api/alerts/${alertId}/review`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision: 'confirmado', reason: '' }),
    });
    assert.equal(emptyReasonRes.status, 400);

    // Ciudadano no autorizado -> 403
    const forbiddenRes = await fetch(`${baseUrl}/api/alerts/${alertId}/review`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${citizenToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        decision: 'confirmado',
        reason: 'Intento sin permiso',
      }),
    });
    assert.equal(forbiddenRes.status, 403);

    // Confirmar con motivo válido -> 200 + audit_logs
    const confirmRes = await fetch(`${baseUrl}/api/alerts/${alertId}/review`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        decision: 'confirmado',
        reason: 'Confirmado foco activo mediante telemetría visual de brigada.',
      }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmed = (await confirmRes.json()).item;
    assert.equal(confirmed.status, 'confirmado');

    const auditRes = await pool.query(
      `SELECT action, details FROM audit_logs WHERE entity_type = 'alert' AND entity_id = $1 ORDER BY id DESC LIMIT 1`,
      [String(alertId)]
    );
    assert.equal(auditRes.rows[0].action, 'ALERT_CONFIRMED');
    assert.equal(auditRes.rows[0].details.decision, 'confirmado');
  });
});
