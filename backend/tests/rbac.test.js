import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { pool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase, DEFAULT_DEMO_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
const tokensByRole = {};

const ROLE_CREDENTIALS = [
  { role: 'Administrador', email: 'admin@biorescate.co' },
  { role: 'Coordinador', email: 'coordinador@biorescate.co' },
  { role: 'Analista', email: 'analista@biorescate.co' },
  { role: 'Brigadista', email: 'brigadista@biorescate.co' },
  { role: 'Operador de dron', email: 'dron@biorescate.co' },
  { role: 'Ciudadano', email: 'ciudadano@biorescate.co' },
];

const ENDPOINT_MATRIX = [
  {
    path: '/api/modules/admin-config',
    allowed: ['Administrador'],
  },
  {
    path: '/api/modules/command-center',
    allowed: ['Administrador', 'Coordinador'],
  },
  {
    path: '/api/modules/analytics',
    allowed: ['Administrador', 'Coordinador', 'Analista'],
  },
  {
    path: '/api/modules/field-ops',
    allowed: ['Administrador', 'Coordinador', 'Brigadista'],
  },
  {
    path: '/api/modules/drone-ops',
    allowed: ['Administrador', 'Coordinador', 'Operador de dron'],
  },
  {
    path: '/api/modules/citizen-report',
    allowed: [
      'Administrador',
      'Coordinador',
      'Analista',
      'Brigadista',
      'Operador de dron',
      'Ciudadano',
    ],
  },
];

describe('HU-28 (ST-04): Autenticación JWT y control de acceso para los 6 roles', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('rechaza acceso sin token (401) y con token inválido (401)', async () => {
    const noAuth = await fetch(`${baseUrl}/api/modules/admin-config`);
    assert.equal(noAuth.status, 401);

    const badToken = await fetch(`${baseUrl}/api/modules/admin-config`, {
      headers: { Authorization: 'Bearer token.invalido.firma' },
    });
    assert.equal(badToken.status, 401);
  });

  it('rechaza inicio de sesión con contraseña incorrecta (401)', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@biorescate.co',
        password: 'ClaveIncorrecta999',
      }),
    });
    assert.equal(res.status, 401);
  });

  it('autentica correctamente a cada uno de los 6 roles definidos', async () => {
    for (const cred of ROLE_CREDENTIALS) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cred.email,
          password: DEFAULT_DEMO_PASSWORD,
        }),
      });
      assert.equal(res.status, 200, `Login fallido para ${cred.role}`);
      const data = await res.json();
      assert.ok(data.token, `Sin JWT para ${cred.role}`);
      assert.equal(data.user.role, cred.role);
      tokensByRole[cred.role] = data.token;
    }
  });

  it('verifica acceso autorizado (200) y denegado (403) en la matriz completa de 6 roles', async () => {
    for (const endpoint of ENDPOINT_MATRIX) {
      for (const { role } of ROLE_CREDENTIALS) {
        const expectedStatus = endpoint.allowed.includes(role) ? 200 : 403;
        const res = await fetch(`${baseUrl}${endpoint.path}`, {
          headers: { Authorization: `Bearer ${tokensByRole[role]}` },
        });
        assert.equal(
          res.status,
          expectedStatus,
          `Rol "${role}" en ${endpoint.path} esperaba ${expectedStatus} y obtuvo ${res.status}`
        );
      }
    }
  });

  it('restringe /api/users exclusivamente al rol Administrador', async () => {
    for (const { role } of ROLE_CREDENTIALS) {
      const expected = role === 'Administrador' ? 200 : 403;
      const res = await fetch(`${baseUrl}/api/users`, {
        headers: { Authorization: `Bearer ${tokensByRole[role]}` },
      });
      assert.equal(res.status, expected, `GET /api/users para ${role}`);
    }
  });
});
