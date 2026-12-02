import { useState, useEffect, useCallback, useRef } from 'react';
import type { WSMessage, WSConnectionState, IndicatorData } from '../types/indicators';
import { STATIC_MODE, dataUrl } from '../staticMode';

// Use the same origin in both environments; the production proxy forwards /ws.
const isDev = import.meta.env.DEV;
const WS_URL = isDev
  ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/stream`
  : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/stream`;

const RECONNECT_BASE_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const HEARTBEAT_INTERVAL = 30000;

// Version web: una sola lectura de indicators.json; la fecha de la instantanea va en lastMessage.
function useStaticSnapshot(onMessage?: (data: IndicatorData | IndicatorData[]) => void) {
  const [state, setState] = useState<WSConnectionState>({ status: 'connecting', reconnectAttempts: 0 });
  const onMessageRef = useRef(onMessage);
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch(dataUrl('indicators.json'), { signal: controller.signal }).then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<IndicatorData[]>;
      }),
      fetch(dataUrl('meta.json'), { signal: controller.signal })
        .then(r => (r.ok ? r.json() : {}))
        .catch(() => ({})) as Promise<{ generated_at?: string }>,
    ])
      .then(([indicators, meta]) => {
        onMessageRef.current?.(indicators);
        setState({ status: 'snapshot', lastMessage: meta.generated_at, reconnectAttempts: 0 });
      })
      .catch(error => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        console.error('[datos] No se pudo leer la instantanea:', error);
        setState({ status: 'error', reconnectAttempts: 0 });
      });
    return () => controller.abort();
  }, []);

  const noop = useCallback(() => {}, []);
  return { state, send: noop, disconnect: noop };
}

export const useWebSocket = STATIC_MODE ? useStaticSnapshot : useLiveWebSocket;

function useLiveWebSocket(onMessage?: (data: IndicatorData | IndicatorData[]) => void) {
  const [state, setState] = useState<WSConnectionState>({
    status: 'connecting',
    reconnectAttempts: 0,
  });
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number>();
  const heartbeatIntervalRef = useRef<number>();
  const reconnectAttemptsRef = useRef(0);
  const isMountedRef = useRef(true);
  const onMessageRef = useRef(onMessage);
  // connect se guarda en ref para que scheduleReconnect no cierre sobre un valor viejo
  const connectRef = useRef<() => void>(() => {});

  // Mantener el callback sin recrear la conexion en cada render
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  const clearTimers = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = undefined;
    }
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = undefined;
    }
  }, []);

  const scheduleReconnect = useCallback(() => {
    if (!isMountedRef.current) return;

    const delay = Math.min(
      RECONNECT_BASE_DELAY * Math.pow(2, reconnectAttemptsRef.current),
      MAX_RECONNECT_DELAY
    ) + Math.random() * 1000;

    reconnectTimeoutRef.current = window.setTimeout(() => {
      reconnectAttemptsRef.current += 1;
      setState(prev => ({ ...prev, reconnectAttempts: reconnectAttemptsRef.current }));
      connectRef.current();
    }, delay);
  }, []);

  const startHeartbeat = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
    }
    heartbeatIntervalRef.current = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, HEARTBEAT_INTERVAL);
  }, []);

  const connect = useCallback(() => {
    if (!isMountedRef.current) return;

    setState(prev => ({ ...prev, status: 'connecting' }));

    try {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMountedRef.current) return;
        reconnectAttemptsRef.current = 0;
        setState({ status: 'connected', lastMessage: new Date().toISOString(), reconnectAttempts: 0 });
        startHeartbeat();
      };

      ws.onmessage = (event) => {
        if (!isMountedRef.current) return;
        try {
          const msg: WSMessage = JSON.parse(event.data);
          setState(prev => ({ ...prev, lastMessage: new Date().toISOString() }));

          if (msg.type === 'update' || msg.type === 'init') {
            onMessageRef.current?.(msg.payload as IndicatorData | IndicatorData[]);
          } else if (msg.type === 'error') {
            console.error('[WS] Server error:', msg.payload);
          }
        } catch (e) {
          console.error('[WS] Parse error:', e);
        }
      };

      ws.onclose = (event) => {
        if (!isMountedRef.current) return;
        console.log(`[WS] Disconnected: code=${event.code}, reason=${event.reason}`);
        clearTimers();
        setState(prev => ({ ...prev, status: 'disconnected' }));
        scheduleReconnect();
      };

      ws.onerror = () => {
        if (!isMountedRef.current) return;
        setState(prev => ({ ...prev, status: 'error' }));
      };
    } catch (e) {
      console.error('[WS] Connection failed:', e);
      setState(prev => ({ ...prev, status: 'error' }));
      scheduleReconnect();
    }
  }, [clearTimers, scheduleReconnect, startHeartbeat]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const send = useCallback((msg: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const disconnect = useCallback(() => {
    isMountedRef.current = false;
    clearTimers();
    wsRef.current?.close(1000, 'Client disconnect');
    wsRef.current = null;
  }, [clearTimers]);

  // Montar una sola vez: el efecto no depende de `connect` para no reconectar en cada render
  useEffect(() => {
    isMountedRef.current = true;
    connectRef.current();

    return () => {
      isMountedRef.current = false;
      clearTimers();
      wsRef.current?.close(1000, 'Unmount');
    };
  }, [clearTimers]);

  return { state, send, disconnect, reconnect: connect };
}