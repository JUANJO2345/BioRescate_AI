import https from 'node:https';
import http from 'node:http';
import { URL } from 'node:url';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const clean = arg.replace(/^--/, '');
    const [k, v = 'true'] = clean.split('=');
    return [k, v];
  })
);

const MODE = args.mode || 'normal'; // normal | anomaly | fire | mixed
const BASE_URL = args.url || process.env.BIORESCATE_URL || 'https://localhost:3443';
const INTERVAL_MS = Number(args.interval || 5000);
const ONCE = args.once === 'true';
const SIMULATOR_KEY =
  process.env.SIMULATOR_API_KEY || 'biorescate-iot-dev-key-2026';

const SENSORS = [
  { code: 'SEN-NEV-01', protocol: 'HTTPS' },
  { code: 'SEN-OTUN-02', protocol: 'MQTT' },
  { code: 'SEN-CISNE-03', protocol: 'HTTPS' },
  { code: 'SEN-RUIZ-04', protocol: 'MQTT' },
];

function buildPayload(sensor, tick) {
  let effectiveMode = MODE;
  if (MODE === 'mixed') {
    if (tick % 3 === 1 && sensor.code === 'SEN-CISNE-03') effectiveMode = 'anomaly';
    else if (tick % 3 === 2 && sensor.code === 'SEN-OTUN-02') effectiveMode = 'fire';
    else effectiveMode = 'normal';
  }

  if (effectiveMode === 'anomaly') {
    return {
      sensorCode: sensor.code,
      protocol: sensor.protocol,
      temperatureC: 390,
      humidityPct: -12,
      smokePpm: -25,
      windSpeedKmh: 14,
      windDirectionDeg: 110,
    };
  }

  if (effectiveMode === 'fire') {
    return {
      sensorCode: sensor.code,
      protocol: sensor.protocol,
      temperatureC: Number((31.5 + Math.random() * 6).toFixed(1)),
      humidityPct: Number((15 + Math.random() * 5).toFixed(1)),
      smokePpm: Number((165 + Math.random() * 85).toFixed(1)),
      windSpeedKmh: Number((22 + Math.random() * 10).toFixed(1)),
      windDirectionDeg: 65,
    };
  }

  return {
    sensorCode: sensor.code,
    protocol: sensor.protocol,
    temperatureC: Number((10 + Math.random() * 5).toFixed(1)),
    humidityPct: Number((62 + Math.random() * 15).toFixed(1)),
    smokePpm: Number((12 + Math.random() * 10).toFixed(1)),
    windSpeedKmh: Number((8 + Math.random() * 7).toFixed(1)),
    windDirectionDeg: 120,
  };
}

function postJson(targetUrl, body) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === 'https:' ? https : http;
    const raw = JSON.stringify(body);
    const req = transport.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname,
        method: 'POST',
        rejectUnauthorized: false,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(raw),
          'x-simulator-key': SIMULATOR_KEY,
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, data });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(raw);
    req.end();
  });
}

async function runCycle(tick) {
  for (const sensor of SENSORS) {
    const payload = buildPayload(sensor, tick);
    try {
      const res = await postJson(`${BASE_URL}/api/readings/ingest`, payload);
      console.log(
        `[tick=${tick}] ${sensor.code} (${sensor.protocol}) -> HTTP ${res.status} | temp=${payload.temperatureC}°C hum=${payload.humidityPct}% humo=${payload.smokePpm}ppm`
      );
    } catch (err) {
      console.error(`[tick=${tick}] Error enviando ${sensor.code}:`, err.message);
    }
  }
}

async function main() {
  console.log(
    `Simulador BioRescate AI | modo=${MODE} | destino=${BASE_URL} | intervalo=${INTERVAL_MS}ms`
  );
  let tick = 0;
  await runCycle(tick);
  if (ONCE) return;

  setInterval(() => {
    tick += 1;
    runCycle(tick);
  }, INTERVAL_MS);
}

main();
