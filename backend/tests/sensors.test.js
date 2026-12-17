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

describe('HU-01 (ST-16..ST-19): Inventario georreferenciado de sensores', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    adminToken = await loginAs('admin@biorescate.co');
    coordToken = await loginAs('coordinador@biorescate.co');
  });

  after(async () => {
    for (const id of createdSensorIds) {
      await pool.query('DELETE FROM sensors WHERE id = $1', [id]);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('crea, edita y desactiva lógicamente un sensor sin borrar el registro', async () => {
    const code = `SEN-TEST-${Date.now()}`;
    const createRes = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        name: 'Sensor Prueba Páramo',
        sensorType: 'multivariable',
        zoneCode: 'PARAMO_LOS_NEVADOS',
        latitude: 4.89,
        longitude: -75.34,
        elevationM: 4000,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).item;
    createdSensorIds.push(created.id);
    assert.equal(created.isActive, true);

    const editRes = await fetch(`${baseUrl}/api/sensors/${created.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        name: 'Sensor Prueba Páramo Editado',
        sensorType: 'temperatura',
        zoneCode: 'PARAMO_LOS_NEVADOS',
        latitude: 4.895,
        longitude: -75.342,
        elevationM: 4050,
      }),
    });
    assert.equal(editRes.status, 200);
    assert.equal((await editRes.json()).item.name, 'Sensor Prueba Páramo Editado');

    const offRes = await fetch(`${baseUrl}/api/sensors/${created.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(offRes.status, 200);
    assert.equal((await offRes.json()).item.isActive, false);

    // El registro sigue existiendo tras la desactivación lógica
    const getRes = await fetch(`${baseUrl}/api/sensors/${created.id}`, {
      headers: { Authorization: `Bearer ${coordToken}` },
    });
    assert.equal(getRes.status, 200);
  });

  it('rechaza con 400 coordenadas fuera de rango o fuera del territorio de operación', async () => {
    for (const coords of [
      { latitude: 95, longitude: -75.3 },
      { latitude: 4.8, longitude: -190 },
      { latitude: 40.4, longitude: -3.7 },
    ]) {
      const res = await fetch(`${baseUrl}/api/sensors`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: 'SEN-BAD-GEO',
          name: 'Sensor Fuera de Rango',
          sensorType: 'humo',
          ...coords,
        }),
      });
      assert.equal(res.status, 400);
    }
  });

  it('restringe alta/edición/desactivación al rol Administrador (403)', async () => {
    const res = await fetch(`${baseUrl}/api/sensors`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${coordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code: 'SEN-UNAUTH',
        name: 'No autorizado',
        sensorType: 'humo',
        latitude: 4.8,
        longitude: -75.4,
      }),
    });
    assert.equal(res.status, 403);
  });
});
