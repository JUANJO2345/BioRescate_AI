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

describe('HU-06 (ST-34..ST-36): Motor de detección contra umbrales e IA', () => {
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
      await pool.query('DELETE FROM fire_hotspots WHERE sensor_id = $1', [id]);
      await pool.query('DELETE FROM sensor_readings WHERE sensor_id = $1', [id]);
      await pool.query('DELETE FROM sensors WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('mantiene monitoreo estable sin focos cuando las lecturas están en rango normal', async () => {
    const code = `SEN-DET-OK-${Date.now()}`;
    const sRes = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        name: 'Sensor Rango Normal',
        sensorType: 'multivariable',
        zoneCode: 'PARAMO_LOS_NEVADOS',
        latitude: 4.9,
        longitude: -75.34,
      }),
    });
    const sensor = (await sRes.json()).item;
    createdSensorIds.push(sensor.id);

    const ing = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        temperatureC: 11,
        humidityPct: 75,
        smokePpm: 15,
        windSpeedKmh: 8,
        windDirectionDeg: 100,
      }),
    }).then((r) => r.json());

    assert.equal(ing.detectionTriggered, false);
    assert.equal(ing.hotspot, null);
  });

  it('detecta y registra foco georreferenciado cuando las métricas superan umbrales e IA', async () => {
    const code = `SEN-DET-FIRE-${Date.now()}`;
    const sRes = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        name: 'Sensor Ignición Test',
        sensorType: 'multivariable',
        zoneCode: 'PARAMO_LOS_NEVADOS',
        latitude: 4.91,
        longitude: -75.33,
      }),
    });
    const sensor = (await sRes.json()).item;
    createdSensorIds.push(sensor.id);

    const ing = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        temperatureC: 34,
        humidityPct: 16,
        smokePpm: 210,
        windSpeedKmh: 26,
        windDirectionDeg: 60,
      }),
    }).then((r) => r.json());

    assert.equal(ing.detectionTriggered, true);
    assert.ok(ing.hotspot);
    assert.equal(ing.hotspot.sensorId, sensor.id);
    assert.equal(ing.hotspot.severity, 'Crítica');
    assert.ok(ing.hotspot.ignitionProbability >= 0.72);

    const hotspotsRes = await fetch(`${baseUrl}/api/hotspots`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }).then((r) => r.json());
    assert.ok(hotspotsRes.items.some((h) => h.id === ing.hotspot.id));
  });
});
