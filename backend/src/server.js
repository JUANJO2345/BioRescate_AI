import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { ensureTlsCerts } from '../scripts/generate-certs.js';
import { createPlainHttpRejectionApp } from './middlewares/https.middleware.js';
import { attachWebSocketServer } from './realtime/wsHub.js';

export function createTlsServer(app, certs = ensureTlsCerts()) {
  return https.createServer(
    {
      key: certs.key,
      cert: certs.cert,
      minVersion: 'TLSv1.2',
    },
    app
  );
}

export function startServers({
  httpsPort = env.httpsPort,
  httpPort = env.httpPort,
} = {}) {
  const app = createApp();
  const certs = ensureTlsCerts();

  const httpsServer = createTlsServer(app, certs);
  attachWebSocketServer(httpsServer, '/ws');
  const httpRejectionServer = http.createServer(createPlainHttpRejectionApp());

  httpsServer.listen(httpsPort, () => {
    console.log(
      `BioRescate AI HTTPS (TLS 1.2+) escuchando en https://localhost:${httpsPort}`
    );
  });

  httpRejectionServer.listen(httpPort, () => {
    console.log(
      `BioRescate AI HTTP plano bloqueado (426 Upgrade Required) en http://localhost:${httpPort}`
    );
  });

  return { httpsServer, httpRejectionServer };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServers();
}
