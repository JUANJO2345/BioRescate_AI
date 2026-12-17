import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase, DEFAULT_DEMO_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
let analystToken;

async function loginAs(email) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: DEFAULT_DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

describe('HU-45 (ST-29..ST-30): Intercambio de datos mediante API REST JSON y GeoJSON', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    analystToken = await loginAs('analista@biorescate.co');
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('entrega capas estándar GeoJSON RFC 7946 para sensores, focos/perímetros, alertas e incidentes', async () => {
    for (const path of [
      '/api/geojson/sensors',
      '/api/geojson/hotspots',
      '/api/geojson/alerts',
      '/api/geojson/incidents',
    ]) {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: { Authorization: `Bearer ${analystToken}` },
      });
      assert.equal(res.status, 200);
      const fc = await res.json();
      assert.equal(fc.type, 'FeatureCollection');
      assert.ok(Array.isArray(fc.features));
      assert.ok(fc.features.length >= 1, `Sin features en ${path}`);
      for (const feature of fc.features) {
        assert.equal(feature.type, 'Feature');
        assert.ok(feature.geometry?.type);
        assert.ok(Array.isArray(feature.geometry.coordinates));
      }
    }

    const hotspotsFc = await fetch(`${baseUrl}/api/geojson/hotspots`, {
      headers: { Authorization: `Bearer ${analystToken}` },
    }).then((r) => r.json());
    const polygon = hotspotsFc.features.find((f) => f.geometry.type === 'Polygon');
    assert.ok(polygon, 'Debe incluir polígono de perímetro/zona crítica');
    const ring = polygon.geometry.coordinates[0];
    assert.deepEqual(ring[0], ring[ring.length - 1]);

    const layersRes = await fetch(`${baseUrl}/api/geojson/layers`, {
      headers: { Authorization: `Bearer ${analystToken}` },
    }).then((r) => r.json());
    assert.equal(layersRes.format, 'GeoJSON (RFC 7946)');
    assert.ok(layersRes.layers.sensors);
    assert.ok(layersRes.layers.hotspots);
    assert.ok(layersRes.layers.alerts);
    assert.ok(layersRes.layers.incidents);
  });
});
