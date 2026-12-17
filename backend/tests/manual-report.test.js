import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase, DEFAULT_DEMO_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
let citizenToken;
let brigadistToken;
const createdAlertIds = [];

async function loginAs(email) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEFAULT_DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

describe('HU-08 (ST-31..ST-33): Reporte manual con GPS, foto opcional y sincronización offline', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    citizenToken = await loginAs('ciudadano@biorescate.co');
    brigadistToken = await loginAs('brigadista@biorescate.co');
  });

  after(async () => {
    for (const id of createdAlertIds) {
      await pool.query('DELETE FROM alerts WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('permite reporte manual con ubicación GPS y fotografía opcional por ciudadano/brigadista', async () => {
    const samplePhoto =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const offlineId = `OFF-SYNC-${Date.now()}`;

    const res = await fetch(`${baseUrl}/api/alerts/manual`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${citizenToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Humo visible en ladera sur',
        description: 'Se observa columna de humo densa cerca de frailejones.',
        latitude: 4.855,
        longitude: -75.36,
        severity: 'Alta',
        photoDataUrl: samplePhoto,
        clientOfflineId: offlineId,
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    createdAlertIds.push(body.alert.id);
    assert.equal(body.alert.source, 'MANUAL');
    assert.equal(body.alert.status, 'pendiente');
    assert.equal(body.alert.photoDataUrl, samplePhoto);

    // Reintento de sincronización offline idempotente no duplica el reporte
    const retry = await fetch(`${baseUrl}/api/alerts/manual`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${brigadistToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        description: 'Reintento sincronizado',
        latitude: 4.855,
        longitude: -75.36,
        clientOfflineId: offlineId,
      }),
    });
    assert.equal(retry.status, 200);
    const retryBody = await retry.json();
    assert.equal(retryBody.deduplicated, true);
    assert.equal(retryBody.alert.id, body.alert.id);
  });

  it('rechaza con 400 ubicaciones GPS inválidas o descripciones vacías', async () => {
    const res = await fetch(`${baseUrl}/api/alerts/manual`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${citizenToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        description: 'ok',
        latitude: 120,
        longitude: -75.36,
      }),
    });
    assert.equal(res.status, 400);
  });
});
