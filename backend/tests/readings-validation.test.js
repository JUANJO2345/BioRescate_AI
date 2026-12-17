import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase, DEFAULT_DEMO_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
let adminToken;
const createdSensorIds = [];

async function loginAs(email) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEFAULT_DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

describe('HU-05 (ST-26..ST-28): Validación física de lecturas y notificación técnica', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    adminToken = await loginAs('admin@biorescate.co');
  });

  after(async () => {
    for (const id of createdSensorIds) {
      await pool.query('DELETE FROM technical_notifications WHERE sensor_id = $1', [id]);
      await pool.query('DELETE FROM sensor_readings WHERE sensor_id = $1', [id]);
      await pool.query('DELETE FROM sensors WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('marca lecturas físicamente imposibles, excluye detección y notifica al 3er fallo consecutivo', async () => {
    const code = `SEN-ANOM-${Date.now()}`;
    const sRes = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        name: 'Sensor Prueba Anomalías',
        sensorType: 'multivariable',
        latitude: 4.88,
        longitude: -75.34,
      }),
    });
    const sensor = (await sRes.json()).item;
    createdSensorIds.push(sensor.id);

    // 1 lectura válida inicial
    const okRes = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        temperatureC: 14,
        humidityPct: 70,
        smokePpm: 20,
        windSpeedKmh: 10,
        windDirectionDeg: 90,
      }),
    });
    assert.equal(okRes.status, 201);
    assert.equal((await okRes.json()).shouldRunDetection, true);

    // 3 lecturas anómalas consecutivas
    let thirdBody = null;
    for (let i = 1; i <= 3; i += 1) {
      const anomRes = await fetch(`${baseUrl}/api/readings/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-simulator-key': env.simulatorKey,
        },
        body: JSON.stringify({
          sensorCode: code,
          temperatureC: 450,
          humidityPct: -15,
          smokePpm: -20,
          windSpeedKmh: 10,
          windDirectionDeg: 90,
        }),
      });
      assert.equal(anomRes.status, 201);
      const body = await anomRes.json();
      assert.equal(body.reading.isValid, false);
      assert.equal(body.shouldRunDetection, false);
      assert.ok(body.reading.anomalyReasons.length >= 3);
      if (i === 3) thirdBody = body;
    }

    assert.ok(thirdBody.technicalNotification);
    assert.equal(thirdBody.technicalNotification.consecutiveCount, 3);

    // Verifica que la última lectura válida se conservó intacta
    const sensorAfter = await fetch(`${baseUrl}/api/sensors/${sensor.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => r.json());
    assert.equal(sensorAfter.item.lastValidReading.temperatureC, 14);
    assert.equal(sensorAfter.item.consecutiveAnomalies, 3);

    const notifs = await fetch(`${baseUrl}/api/readings/notifications`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => r.json());
    assert.ok(notifs.items.some((n) => n.sensorCode === code));
  });
});
