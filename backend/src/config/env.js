import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  httpsPort: Number(process.env.HTTPS_PORT || 3443),
  httpPort: Number(process.env.HTTP_PORT || 3000),
  corsOrigin: process.env.CORS_ORIGIN || 'https://localhost:5173',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://biorescate:BioRescate2026!@127.0.0.1:5432/biorescate_db',
  testDatabaseUrl:
    process.env.TEST_DATABASE_URL ||
    'postgresql://biorescate:BioRescate2026!@127.0.0.1:5432/biorescate_test',
  dbSsl: process.env.DB_SSL !== 'false',
  jwtSecret:
    process.env.JWT_SECRET || 'biorescate_ai_dev_jwt_secret_2026_un_manizales',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),
  simulatorKey:
    process.env.SIMULATOR_API_KEY || 'biorescate-iot-dev-key-2026',
};
