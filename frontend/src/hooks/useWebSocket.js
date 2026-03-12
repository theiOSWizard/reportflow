import { useEffect, useRef, useCallback } from 'react';

export function useWebSocket(handlers = {}) {
  const ws = useRef(null);
  const token = localStorage.getItem('accessToken');
  const wsUrl = import.meta.env.VITE_WS_URL || `ws://${window.location.host}`;

  const connect = useCallback(() => {
    if (!token) return;
    ws.current = new WebSocket(`${wsUrl}?token=${token}`);

    ws.current.onmessage = (evt) => {
      try {
        const { event, data } = JSON.parse(evt.data);
        handlers[event]?.(data);
      } catch {}
    };

    ws.current.onclose = () => {
      setTimeout(connect, 3000); // reconnect after 3s
    };
  }, [token]);

  useEffect(() => {
    connect();
    return () => ws.current?.close();
  }, [connect]);
}
