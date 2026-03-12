import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger.js';

const clients = new Map(); // orgId -> Set of WebSocket connections

export function setupWebSocket(wss) {
  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');

    if (!token) {
      ws.close(1008, 'Missing token');
      return;
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      ws.close(1008, 'Invalid token');
      return;
    }

    const { orgId } = payload;
    if (!clients.has(orgId)) clients.set(orgId, new Set());
    clients.get(orgId).add(ws);

    logger.info(`WebSocket connected: org=${orgId}`);

    ws.on('close', () => {
      clients.get(orgId)?.delete(ws);
      if (clients.get(orgId)?.size === 0) clients.delete(orgId);
    });

    ws.on('error', (err) => logger.error('WebSocket error:', err));

    // Send ping every 30s to keep alive
    const ping = setInterval(() => {
      if (ws.readyState === ws.OPEN) ws.ping();
    }, 30000);

    ws.on('close', () => clearInterval(ping));
  });
}

export function broadcast(orgId, event, data) {
  const orgClients = clients.get(orgId);
  if (!orgClients?.size) return;

  const message = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  orgClients.forEach(ws => {
    if (ws.readyState === ws.OPEN) ws.send(message);
  });
}
