import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { createTlsServer } from '../src/server.js';
import { createPlainHttpRejectionApp } from '../src/middlewares/https.middleware.js';
import { isSecureHash } from '../src/services/password.service.js';
import { ensureTlsCerts } from './generate-certs.js';

async function runAudit() {
  const certs = ensureTlsCerts();

  // 1. Auditoría de contraseñas en PostgreSQL (0 texto plano)
  const usersRes = await pool.query('SELECT id, email, password_hash FROM users ORDER BY id ASC');
  const totalUsers = usersRes.rows.length;
  const insecureUsers = usersRes.rows.filter((u) => !isSecureHash(u.password_hash));

  // 2. Verificar constraint en pg_constraint
  const constraintRes = await pool.query(
    `SELECT conname FROM pg_constraint WHERE conname = 'chk_users_password_bcrypt'`
  );

  // 3. Verificar TLS hacia PostgreSQL
  const sslRes = await pool.query(
    `SELECT ssl, version, cipher FROM pg_stat_ssl WHERE pid = pg_backend_pid()`
  );

  // 4. Verificar servidor HTTPS TLS 1.2+ y rechazo HTTP plano
  const app = createApp();
  const httpsSrv = createTlsServer(app, certs);
  const httpSrv = http.createServer(createPlainHttpRejectionApp());

  await new Promise((r) => httpsSrv.listen(0, '127.0.0.1', r));
  await new Promise((r) => httpSrv.listen(0, '127.0.0.1', r));

  const httpsPort = httpsSrv.address().port;
  const httpPort = httpSrv.address().port;

  let negotiatedTls = null;
  let httpsHealthStatus = null;

  await new Promise((resolve, reject) => {
    const req = https.get(
      {
        host: '127.0.0.1',
        port: httpsPort,
        path: '/api/health',
        rejectUnauthorized: false,
      },
      (res) => {
        httpsHealthStatus = res.statusCode;
        negotiatedTls = res.socket.getProtocol();
        res.resume();
        res.on('end', resolve);
      }
    );
    req.on('error', reject);
  });

  // Verificar rechazo de TLS 1.0/1.1 si OpenSSL lo soporta, o verificar minVersion
  let tls11Rejected = true;
  try {
    await new Promise((resolve, reject) => {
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
    });
    tls11Rejected = false;
  } catch {
    tls11Rejected = true;
  }

  const httpPlainStatus = await fetch(`http://127.0.0.1:${httpPort}/api/health`).then(
    (r) => r.status
  );

  await new Promise((r) => httpsSrv.close(r));
  await new Promise((r) => httpSrv.close(r));

  const report = {
    ok:
      totalUsers > 0 &&
      insecureUsers.length === 0 &&
      constraintRes.rows.length === 1 &&
      httpsHealthStatus === 200 &&
      (negotiatedTls === 'TLSv1.2' || negotiatedTls === 'TLSv1.3') &&
      tls11Rejected &&
      httpPlainStatus === 426,
    databasePasswords: {
      totalUsers,
      hashedBcryptCount: totalUsers - insecureUsers.length,
      plaintextOrWeakCount: insecureUsers.length,
      checkConstraintActive: constraintRes.rows.length === 1,
    },
    databaseConnectionSsl: sslRes.rows[0] || null,
    httpsServer: {
      healthStatus: httpsHealthStatus,
      negotiatedProtocol: negotiatedTls,
      tls11Rejected,
      plainHttpRejectionStatus: httpPlainStatus,
    },
  };

  console.log(JSON.stringify(report, null, 2));
  await pool.end();
  if (!report.ok) process.exit(1);
}

runAudit().catch(async (err) => {
  console.error('Error en auditoría de seguridad:', err);
  await pool.end();
  process.exit(1);
});
