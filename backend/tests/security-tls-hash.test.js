import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import { pool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import { createTlsServer } from '../src/server.js';
import { createPlainHttpRejectionApp } from '../src/middlewares/https.middleware.js';
import { ensureTlsCerts } from '../scripts/generate-certs.js';
import { isSecureHash } from '../src/services/password.service.js';

let httpsServer;
let httpServer;
let httpsPort;
let httpPort;

describe('HU-36 (ST-05 y ST-06): Cifrado TLS 1.2+ y hash seguro sin texto plano', () => {
  before(async () => {
    await runMigrations(pool);
    await seedDatabase(pool);
    const certs = ensureTlsCerts();
    const app = createApp();
    httpsServer = createTlsServer(app, certs);
    httpServer = http.createServer(createPlainHttpRejectionApp());
    await new Promise((r) => httpsServer.listen(0, '127.0.0.1', r));
    await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
    httpsPort = httpsServer.address().port;
    httpPort = httpServer.address().port;
  });

  after(async () => {
    await new Promise((r) => httpsServer.close(r));
    await new Promise((r) => httpServer.close(r));
    await pool.end();
  });

  it('el 100% de las contraseñas en PostgreSQL usan hash bcrypt seguro (0 texto plano)', async () => {
    const { rows } = await pool.query('SELECT email, password_hash FROM users');
    assert.ok(rows.length >= 6);
    for (const row of rows) {
      assert.ok(
        isSecureHash(row.password_hash),
        `Contraseña insegura detectada para ${row.email}`
      );
    }
  });

  it('PostgreSQL rechaza insertar contraseñas en texto plano mediante CHECK constraint', async () => {
    const { rows: roleRows } = await pool.query('SELECT id FROM roles LIMIT 1');
    await assert.rejects(
      pool.query(
        `INSERT INTO users (full_name, email, password_hash, role_id)
         VALUES ('Intento Inseguro', 'inseguro@test.co', 'clave_texto_plano', $1)`,
        [roleRows[0].id]
      ),
      /chk_users_password_bcrypt/
    );
  });

  it('negocia HTTPS con TLS 1.2 o superior y rechaza TLS 1.1', async () => {
    const result = await new Promise((resolve, reject) => {
      const req = https.get(
        {
          host: '127.0.0.1',
          port: httpsPort,
          path: '/api/health',
          rejectUnauthorized: false,
        },
        (res) => {
          const protocol = res.socket.getProtocol();
          res.resume();
          res.on('end', () => resolve({ status: res.statusCode, protocol }));
        }
      );
      req.on('error', reject);
    });

    assert.equal(result.status, 200);
    assert.ok(
      result.protocol === 'TLSv1.2' || result.protocol === 'TLSv1.3',
      `Protocolo TLS inesperado: ${result.protocol}`
    );

    await assert.rejects(
      new Promise((resolve, reject) => {
        const sock = tls.connect(
          {
            host: '127.0.0.1',
            port: httpsPort,
            minVersion: 'TLSv1.1',
            maxVersion: 'TLSv1.1',
            rejectUnauthorized: false,
          },
          () => {
            sock.end();
            resolve();
          }
        );
        sock.on('error', reject);
      })
    );
  });

  it('rechaza tráfico HTTP sin cifrar con estado 426 Upgrade Required', async () => {
    const res = await fetch(`http://127.0.0.1:${httpPort}/api/health`);
    assert.equal(res.status, 426);
    const body = await res.json();
    assert.match(body.error, /HTTPS/i);
  });
});
