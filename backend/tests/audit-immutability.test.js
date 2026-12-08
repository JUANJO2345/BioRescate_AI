import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase, DEFAULT_DEMO_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let server;
let baseUrl;
let adminToken;
let coordinatorToken;

async function loginAs(email, password = DEFAULT_DEMO_PASSWORD) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return { status: res.status, data: await res.json() };
}

describe('HU-29 (ST-07, ST-08, ST-09): Log de auditoría automático e inmutable', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    adminToken = (await loginAs('admin@biorescate.co')).data.token;
    coordinatorToken = (await loginAs('coordinador@biorescate.co')).data.token;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('registra automáticamente acciones críticas con usuario, rol, IP, fecha/hora y detalle', async () => {
    const failedEmail = `intruder-${Date.now()}@biorescate.co`;
    const failRes = await loginAs(failedEmail, 'ClaveMala123');
    assert.equal(failRes.status, 401);

    const deniedRes = await fetch(`${baseUrl}/api/modules/admin-config`, {
      headers: { Authorization: `Bearer ${coordinatorToken}` },
    });
    assert.equal(deniedRes.status, 403);

    const { rows } = await pool.query(
      `SELECT id, username, user_role, ip_address, action, entity_type, details, created_at
       FROM audit_logs
       WHERE username = $1
       ORDER BY id DESC LIMIT 1`,
      [failedEmail]
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].action, 'AUTH_LOGIN_FAILED');
    assert.ok(rows[0].ip_address);
    assert.ok(rows[0].created_at);
    assert.equal(rows[0].details.reason, 'Usuario no encontrado');

    const rbacRes = await pool.query(
      `SELECT action, user_role, entity_id
       FROM audit_logs
       WHERE username = 'coordinador@biorescate.co' AND action = 'RBAC_ACCESS_DENIED'
       ORDER BY id DESC LIMIT 1`
    );
    assert.equal(rbacRes.rows.length, 1);
    assert.equal(rbacRes.rows[0].user_role, 'Coordinador');
    assert.equal(rbacRes.rows[0].entity_id, '/api/modules/admin-config');
  });

  it('permite lectura GET /api/audit-logs solo a Administrador y bloquea a otros roles', async () => {
    const adminRes = await fetch(`${baseUrl}/api/audit-logs?limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminRes.status, 200);
    const body = await adminRes.json();
    assert.ok(Array.isArray(body.items));
    assert.ok(body.total >= 1);

    const coordRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${coordinatorToken}` },
    });
    assert.equal(coordRes.status, 403);
  });

  it('bloquea PUT, PATCH y DELETE en /api/audit-logs incluso para Administrador (403)', async () => {
    const listRes = await fetch(`${baseUrl}/api/audit-logs?limit=1`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const { items } = await listRes.json();
    const targetId = items[0].id;

    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const res = await fetch(`${baseUrl}/api/audit-logs/${targetId}`, {
        method,
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: method === 'DELETE' ? undefined : JSON.stringify({ action: 'ALTERADO' }),
      });
      assert.equal(res.status, 403, `Método ${method} debía retornar 403`);
      const errBody = await res.json();
      assert.match(errBody.error, /inmutable/i);
    }

    const blockedEvents = await pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM audit_logs
       WHERE action = 'AUDIT_MUTATION_BLOCKED' AND entity_id = $1`,
      [String(targetId)]
    );
    assert.ok(blockedEvents.rows[0].cnt >= 3);
  });

  it('impide UPDATE y DELETE directamente en PostgreSQL mediante triggers de inmutabilidad', async () => {
    const { rows } = await pool.query(
      'SELECT id, action FROM audit_logs ORDER BY id DESC LIMIT 1'
    );
    const row = rows[0];

    await assert.rejects(
      pool.query('UPDATE audit_logs SET action = $1 WHERE id = $2', [
        'MANIPULADO',
        row.id,
      ]),
      /inmutable/i
    );

    await assert.rejects(
      pool.query('DELETE FROM audit_logs WHERE id = $1', [row.id]),
      /inmutable/i
    );

    const check = await pool.query('SELECT action FROM audit_logs WHERE id = $1', [
      row.id,
    ]);
    assert.equal(check.rows[0].action, row.action);
  });

  it('la vista frontend AuditLogsPage.jsx es estrictamente de solo lectura', async () => {
    const uiPath = path.resolve(__dirname, '../../frontend/src/pages/AuditLogsPage.jsx');
    const content = await fs.readFile(uiPath, 'utf8');
    assert.match(content, /Solo Lectura/i);
    assert.doesNotMatch(content, /method:\s*['"](PUT|PATCH|DELETE)['"]/i);
  });
});
