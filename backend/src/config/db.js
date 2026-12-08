import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

export function createPool(connectionString = env.databaseUrl) {
  return new Pool({
    connectionString,
    ssl: env.dbSsl
      ? {
          rejectUnauthorized: false,
          minVersion: 'TLSv1.2',
        }
      : false,
  });
}

export const pool = createPool();

export async function query(text, params = []) {
  return pool.query(text, params);
}
