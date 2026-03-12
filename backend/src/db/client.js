import pg from 'pg';
import { logger } from '../utils/logger.js';

const { Pool } = pg;

let pool;

export async function connectDB() {
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  // Test connection
  const client = await pool.connect();
  const result = await client.query('SELECT NOW()');
  client.release();
  logger.info(`✅ PostgreSQL connected at ${result.rows[0].now}`);
  return pool;
}

export function getDB() {
  if (!pool) throw new Error('Database not connected. Call connectDB() first.');
  return pool;
}

export async function query(sql, params) {
  const db = getDB();
  return db.query(sql, params);
}
