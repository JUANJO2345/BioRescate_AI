import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import { pool } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase, DEFAULT_DEMO_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import { attachWebSocketServer } from '../src/realtime/wsHub.js';

let server;
let baseUrl;
let wsUrl;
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

describe('HU-07 (ST-37..ST-38): Alertas automáticas < 60 s y agrupación anti-saturación', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    attachWebSocketServer(server, '/ws');
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;
    wsUrl = `ws://127.0.0.1:${port}/ws`;
    adminToken = await loginAs('admin@biorescate.co');
  });

  after(async () => {
    for (const id of createdSensorIds) {
      await pool.query('DELETE FROM alerts WHERE sensor_id = $1', [id]);
      await pool.query('DELETE FROM fire_hotspots WHERE sensor_id = $1', [id]);
      await pool.query('DELETE FROM sensor_readings WHERE sensor_id = $1', [id]);
      await pool.query('DELETE FROM sensors WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('genera alerta automática con aviso WebSocket en < 60 s y agrupa lecturas repetidas', async () => {
    const code = `SEN-ALT-${Date.now()}`;
    const sensor = (
      await fetch(`${baseUrl}/api/sensors`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code,
          name: 'Sensor Alerta Automática',
          sensorType: 'multivariable',
          zoneCode: 'PARAMO_LOS_NEVADOS',
          latitude: 4.899,
          longitude: -75.344,
        }),
      }).then((r) => r.json())
    ).item;
    createdSensorIds.push(sensor.id);

    const ws = new WebSocket(wsUrl);
    const alertEvents = [];
    await new Promise((resolve) => ws.once('open', resolve));
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ALERT_TRIGGERED' && msg.payload.alert.sensorId === sensor.id) {
        alertEvents.push(msg.payload);
      }
    });

    const t0 = Date.now();
    // 1ra lectura crítica -> crea alerta nueva
    const res1 = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        temperatureC: 33,
        humidityPct: 18,
        smokePpm: 195,
        windSpeedKmh: 20,
        windDirectionDeg: 75,
      }),
    }).then((r) => r.json());

    assert.ok(res1.alert);
    assert.equal(res1.alert.status, 'pendiente');
    assert.equal(res1.alert.groupedCount, 1);
    assert.equal(res1.alertGrouped, false);
    assert.ok(Date.now() - t0 < 60000);

    // 2da lectura crítica seguida -> agrupa en la misma alerta activa
    const res2 = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        temperatureC: 35,
        humidityPct: 15,
        smokePpm: 230,
        windSpeedKmh: 24,
        windDirectionDeg: 75,
      }),
    }).then((r) => r.json());

    assert.equal(res2.alert.id, res1.alert.id);
    assert.equal(res2.alertGrouped, true);
    assert.equal(res2.alert.groupedCount, 2);

    await new Promise((r) => setTimeout(r, 150));
    ws.close();
    assert.ok(alertEvents.length >= 2);
  });
});
