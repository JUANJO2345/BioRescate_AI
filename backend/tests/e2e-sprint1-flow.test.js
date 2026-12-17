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
let citizenToken;

const createdSensorIds = [];
const createdAlertIds = [];
const createdIncidentIds = [];

async function loginAs(email) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEFAULT_DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

describe('HU-13 (ST-43): Flujo integral E2E Sprint 1 (RBAC, IoT, WS <10s, IA, GeoJSON, Mapa e Incidentes)', () => {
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
    citizenToken = await loginAs('ciudadano@biorescate.co');
  });

  after(async () => {
    for (const id of createdIncidentIds) {
      await pool.query('DELETE FROM incidents WHERE id = $1', [id]);
    }
    for (const id of createdAlertIds) {
      await pool.query('DELETE FROM alerts WHERE id = $1', [id]);
    }
    for (const sensorId of createdSensorIds) {
      await pool.query('DELETE FROM alerts WHERE sensor_id = $1', [sensorId]);
      await pool.query('DELETE FROM fire_hotspots WHERE sensor_id = $1', [sensorId]);
      await pool.query('DELETE FROM technical_notifications WHERE sensor_id = $1', [sensorId]);
      await pool.query('DELETE FROM sensor_readings WHERE sensor_id = $1', [sensorId]);
      await pool.query('DELETE FROM sensors WHERE id = $1', [sensorId]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('ejecuta el flujo completo de punta a punta entre Bloques A, B y C con auditoría y limpieza', async () => {
    // 1. HU-28 / HU-36: RBAC impide a Ciudadano leer auditoría
    const citAuditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(citAuditRes.status, 403);

    // 2. HU-30: Consultar perfil activo de umbrales coherentes (5..60 min)
    const thresholdRes = await fetch(`${baseUrl}/api/thresholds/active`, {
      headers: { Authorization: `Bearer ${coordToken}` },
    });
    assert.equal(thresholdRes.status, 200);
    const activeThreshold = (await thresholdRes.json()).item;
    assert.ok(activeThreshold.predictionIntervalMin >= 5 && activeThreshold.predictionIntervalMin <= 60);
    assert.ok(activeThreshold.tempCriticalC > activeThreshold.tempWarningC);

    // 3. HU-01: Registrar nuevo sensor georreferenciado
    const sensorCode = `SEN-E2E-${Date.now()}`;
    const createSensorRes = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code: sensorCode,
        name: 'Sensor E2E Los Nevados',
        sensorType: 'multivariable',
        zoneCode: 'PARAMO_LOS_NEVADOS',
        latitude: 4.862,
        longitude: -75.358,
        elevationM: 4050,
        samplingIntervalSec: 5,
      }),
    });
    assert.equal(createSensorRes.status, 201);
    const sensor = (await createSensorRes.json()).item;
    createdSensorIds.push(sensor.id);

    // 4. HU-05: Lectura anómala descartada antes del motor de detección
    const anomalyRes = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode,
        protocol: 'HTTPS',
        temperatureC: 195,
        humidityPct: -10,
        smokePpm: 20,
        windSpeedKmh: 12,
        windDirectionDeg: 45,
      }),
    });
    assert.equal(anomalyRes.status, 201);
    const anomalyBody = await anomalyRes.json();
    assert.equal(anomalyBody.reading.isValid, false);
    assert.equal(anomalyBody.hotspot, null);
    assert.equal(anomalyBody.alert, null);

    // 5. HU-02 / HU-06 / HU-07: Ingesta crítica con WebSocket < 10 s, detección y agrupación
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve) => ws.once('open', resolve));

    const wsPromise = new Promise((resolve, reject) => {
      let seenReading = false;
      let seenAlert = false;
      const timer = setTimeout(() => reject(new Error('Timeout eventos WS E2E (> 9.5 s)')), 9500);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'SENSOR_READING' && msg.payload?.sensorCode === sensorCode) {
          seenReading = true;
        }
        if (msg.type === 'ALERT_TRIGGERED' && msg.payload?.alert?.sensorId === sensor.id) {
          seenAlert = true;
        }
        if (seenReading && seenAlert) {
          clearTimeout(timer);
          resolve();
        }
      });
    });

    const t0 = Date.now();
    const fire1Res = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode,
        protocol: 'MQTT',
        temperatureC: 37.5,
        humidityPct: 22.0,
        smokePpm: 280.0,
        windSpeedKmh: 24.0,
        windDirectionDeg: 70,
      }),
    });
    assert.equal(fire1Res.status, 201);
    const fire1Body = await fire1Res.json();
    assert.ok(fire1Body.hotspot?.id);
    assert.ok(fire1Body.alert?.id);
    assert.equal(fire1Body.alert.groupedCount, 1);
    assert.equal(fire1Body.alertGrouped, false);

    await wsPromise;
    assert.ok(Date.now() - t0 < 10000);
    ws.close();

    // Segunda lectura crítica en cooldown agrupa en la misma alerta
    const fire2Res = await fetch(`${baseUrl}/api/readings/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-simulator-key': env.simulatorKey,
      },
      body: JSON.stringify({
        sensorCode,
        protocol: 'MQTT',
        temperatureC: 38.2,
        humidityPct: 20.5,
        smokePpm: 305.0,
        windSpeedKmh: 26.0,
        windDirectionDeg: 75,
      }),
    });
    assert.equal(fire2Res.status, 201);
    const fire2Body = await fire2Res.json();
    assert.equal(fire2Body.alert.id, fire1Body.alert.id);
    assert.equal(fire2Body.alertGrouped, true);
    assert.equal(fire2Body.alert.groupedCount, 2);

    // 6. HU-08: Reporte manual ciudadano con GPS + fotografía + idempotencia offline
    const samplePhoto =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const manualRes = await fetch(`${baseUrl}/api/alerts/manual`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${citizenToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Columna de humo E2E desde sendero',
        description: 'Avistamiento ciudadano verificado en pruebas E2E.',
        latitude: 4.8615,
        longitude: -75.359,
        severity: 'Alta',
        photoDataUrl: samplePhoto,
        clientOfflineId: `E2E-OFF-${Date.now()}`,
      }),
    });
    assert.equal(manualRes.status, 201);
    const manualBody = await manualRes.json();
    createdAlertIds.push(manualBody.alert.id);

    // 7. HU-09 & HU-29: Confirmar alerta automática con motivo obligatorio y verificar auditoría inmutable
    const reviewRes = await fetch(`${baseUrl}/api/alerts/${fire1Body.alert.id}/review`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        decision: 'confirmado',
        reason: 'Confirmación E2E tras correlación de humo y temperatura crítica.',
      }),
    });
    assert.equal(reviewRes.status, 200);
    assert.equal((await reviewRes.json()).item.status, 'confirmado');

    const auditLogsRes = await fetch(`${baseUrl}/api/audit-logs?action=ALERT_CONFIRMED&limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(auditLogsRes.status, 200);
    const auditItems = (await auditLogsRes.json()).items;
    assert.ok(auditItems.some((entry) => String(entry.entity_id) === String(fire1Body.alert.id)));

    // 8. HU-45 & HU-13: Capas GeoJSON RFC 7946 contienen sensor, perímetro poligonal y alerta
    const layersRes = await fetch(`${baseUrl}/api/geojson/layers`, {
      headers: { Authorization: `Bearer ${coordToken}` },
    });
    assert.equal(layersRes.status, 200);
    const geojson = await layersRes.json();
    assert.ok(
      geojson.layers.sensors.features.some((f) => f.properties.code === sensorCode),
      'El sensor E2E debe aparecer en la capa GeoJSON'
    );
    assert.ok(
      geojson.layers.hotspots.features.some(
        (f) => f.geometry.type === 'Polygon' && f.properties.hotspotId === fire1Body.hotspot.id
      ),
      'El perímetro poligonal de zona crítica debe aparecer en la capa GeoJSON'
    );
    assert.ok(
      geojson.layers.alerts.features.some((f) => f.properties.id === fire1Body.alert.id),
      'La alerta confirmada debe aparecer en la capa GeoJSON'
    );

    // 9. HU-26: Apertura de incidente, bitácora, bloqueo de cierre (409), liberación y cierre
    const openIncRes = await fetch(`${baseUrl}/api/incidents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: `Incidente E2E ${sensorCode}`,
        zoneName: 'Sector Los Nevados E2E',
        latitude: 4.862,
        longitude: -75.358,
        severity: 'Alta',
        originAlertRef: fire1Body.alert.code,
        resources: [{ type: 'Brigada', name: 'Brigada E2E Nevados' }],
      }),
    });
    assert.equal(openIncRes.status, 201);
    const incData = await openIncRes.json();
    const incId = incData.incident.id;
    const resourceId = incData.incident.assignedResources[0].id;
    createdIncidentIds.push(incId);

    const logRes = await fetch(`${baseUrl}/api/incidents/${incId}/logs`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        eventType: 'RUTA',
        description: 'Despliegue hacia perímetro calculado por GeoJSON.',
      }),
    });
    assert.equal(logRes.status, 201);

    const prematureClose = await fetch(`${baseUrl}/api/incidents/${incId}/close`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ closureSummary: 'Cierre sin liberar brigada' }),
    });
    assert.equal(prematureClose.status, 409);

    const releaseRes = await fetch(
      `${baseUrl}/api/incidents/${incId}/resources/${resourceId}/release`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${coordToken}` },
      }
    );
    assert.equal(releaseRes.status, 200);

    const closeRes = await fetch(`${baseUrl}/api/incidents/${incId}/close`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ closureSummary: 'Incidente E2E liquidado tras verificación de recursos.' }),
    });
    assert.equal(closeRes.status, 200);
    assert.equal((await closeRes.json()).incident.status, 'Cerrado');
  });
});
