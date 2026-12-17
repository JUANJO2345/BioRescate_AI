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
let coordToken;
const createdSensorIds = [];

async function loginAs(email) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEFAULT_DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

describe('HU-02 (ST-20..ST-25): Ingesta periódica, WebSocket < 10 s y pérdida de paquetes', () => {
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
    coordToken = await loginAs('coordinador@biorescate.co');
  });

  after(async () => {
    for (const id of createdSensorIds) {
      await pool.query('DELETE FROM sensor_readings WHERE sensor_id = $1', [id]);
      await pool.query('DELETE FROM sensors WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('ingesta lecturas HTTPS/MQTT y las refleja por WebSocket en < 10 s', async () => {
    const code = `SEN-WS-${Date.now()}`;
    const sRes = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        name: 'Sensor WebSocket Test',
        sensorType: 'multivariable',
        latitude: 4.89,
        longitude: -75.34,
        samplingIntervalSec: 2,
      }),
    });
    const sensor = (await sRes.json()).item;
    createdSensorIds.push(sensor.id);

    const ws = new WebSocket(wsUrl);
    const receivedPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout WebSocket > 10s')), 9500);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'SENSOR_READING' && msg.payload.sensorCode === code) {
          clearTimeout(timer);
          resolve(msg);
        }
      });
    });

    await new Promise((resolve) => ws.once('open', resolve));
    const t0 = Date.now();
    const ingestRes = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        protocol: 'MQTT',
        temperatureC: 14.5,
        humidityPct: 68.2,
        smokePpm: 18.4,
        windSpeedKmh: 11.3,
        windDirectionDeg: 135,
      }),
    });
    assert.equal(ingestRes.status, 201);

    const wsMsg = await receivedPromise;
    const elapsedMs = Date.now() - t0;
    ws.close();

    assert.ok(elapsedMs < 10000, `Latencia excedió 10s: ${elapsedMs}ms`);
    assert.equal(wsMsg.payload.reading.protocol, 'MQTT');
    assert.equal(wsMsg.payload.reading.temperatureC, 14.5);
    assert.equal(wsMsg.payload.reading.windSpeedKmh, 11.3);
  });

  it('conserva última lectura válida y señala retraso cuando se pierden paquetes', async () => {
    const code = `SEN-DELAY-${Date.now()}`;
    const sRes = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        name: 'Sensor Retraso Test',
        sensorType: 'multivariable',
        latitude: 4.87,
        longitude: -75.35,
        samplingIntervalSec: 2,
      }),
    });
    const sensor = (await sRes.json()).item;
    createdSensorIds.push(sensor.id);

    // Simular lectura válida recibida hace 30 segundos (umbral retraso = 2*3 = 6s)
    const oldTime = new Date(Date.now() - 30000).toISOString();
    await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        protocol: 'HTTPS',
        temperatureC: 15.2,
        humidityPct: 64.0,
        smokePpm: 20.0,
        windSpeedKmh: 9.5,
        windDirectionDeg: 90,
        recordedAt: oldTime,
      }),
    });

    const statusRes = await fetch(`${baseUrl}/api/readings/status`, {
      headers: { Authorization: `Bearer ${coordToken}` },
    });
    assert.equal(statusRes.status, 200);
    const items = (await statusRes.json()).items;
    const item = items.find((s) => s.code === code);
    assert.equal(item.isDelayed, true);
    assert.equal(item.connectivityStatus, 'DELAYED');
    assert.equal(item.lastValidReading.temperatureC, 15.2);
  });

  it('impide nuevas lecturas en sensor desactivado (409) conservando su historial', async () => {
    const code = `SEN-OFF-${Date.now()}`;
    const sRes = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        name: 'Sensor Desactivación Historial',
        sensorType: 'humo',
        latitude: 4.86,
        longitude: -75.36,
      }),
    });
    const sensor = (await sRes.json()).item;
    createdSensorIds.push(sensor.id);

    await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        temperatureC: 12,
        humidityPct: 70,
        smokePpm: 15,
        windSpeedKmh: 8,
        windDirectionDeg: 45,
      }),
    });

    await fetch(`${baseUrl}/api/sensors/${sensor.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isActive: false }),
    });

    const rejected = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode: code,
        temperatureC: 13,
        humidityPct: 68,
        smokePpm: 16,
        windSpeedKmh: 7,
        windDirectionDeg: 50,
      }),
    });
    assert.equal(rejected.status, 409);

    const hist = await fetch(`${baseUrl}/api/readings/sensor/${sensor.id}`, {
      headers: { Authorization: `Bearer ${coordToken}` },
    });
    assert.equal(hist.status, 200);
    assert.equal((await hist.json()).items.length, 1);
  });
});
