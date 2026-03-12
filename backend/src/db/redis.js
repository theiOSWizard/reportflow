import { createClient } from 'redis';
import { logger } from '../utils/logger.js';

let client;

export async function connectRedis() {
  client = createClient({
    url: process.env.REDIS_URL,
    socket: { reconnectStrategy: (retries) => Math.min(retries * 100, 3000) },
  });

  client.on('error', (err) => logger.error('Redis error:', err));
  client.on('reconnecting', () => logger.warn('Redis reconnecting...'));

  await client.connect();
  logger.info('✅ Redis connected');
  return client;
}

export function getRedis() {
  if (!client) throw new Error('Redis not connected. Call connectRedis() first.');
  return client;
}

export async function cacheGet(key) {
  const val = await getRedis().get(key);
  return val ? JSON.parse(val) : null;
}

export async function cacheSet(key, value, ttlSeconds = 900) {
  await getRedis().setEx(key, ttlSeconds, JSON.stringify(value));
}

export async function cacheDel(pattern) {
  const redis = getRedis();
  const keys = await redis.keys(pattern);
  if (keys.length) await redis.del(keys);
}
