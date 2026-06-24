/**
 * useWebSocket — manages WebSocket connection with auto-reconnect.
 */
import { useRef, useState, useCallback, useEffect } from 'react';

const WS_URL = 'ws://127.0.0.1:8000/ws/replay';
const RECONNECT_DELAY = 3000;
const MAX_RECONNECT_ATTEMPTS = 5;

export function useWebSocket() {
  const ws = useRef(null);
  const reconnectTimer = useRef(null);
  const reconnectAttempts = useRef(0);
  const isCompleteRef = useRef(false);     // ref avoids stale-closure in onclose

  const [status, setStatus] = useState('disconnected');
  const [flows, setFlows] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState(null);
  const [isComplete, setIsComplete] = useState(false);

  const cleanup = useCallback(() => {
    if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }
    if (ws.current) {
      ws.current.onopen = null;
      ws.current.onmessage = null;
      ws.current.onerror = null;
      ws.current.onclose = null;
      if (ws.current.readyState === WebSocket.OPEN || ws.current.readyState === WebSocket.CONNECTING) {
        ws.current.close();
      }
      ws.current = null;
    }
  }, []);

  const startReplay = useCallback((fileId) => {
    cleanup();
    setFlows([]);
    setAnalytics(null);
    setError(null);
    setIsComplete(false);
    isCompleteRef.current = false;
    setStatusMessage('Connecting...');
    setStatus('connecting');
    reconnectAttempts.current = 0;

    const connect = () => {
      const socket = new WebSocket(WS_URL);
      ws.current = socket;

      socket.onopen = () => {
        setStatus('connected');
        setStatusMessage('Connected. Starting replay...');
        reconnectAttempts.current = 0;
        socket.send(JSON.stringify({ file_id: fileId }));
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          switch (data.type) {
            case 'status':
              setStatusMessage(data.message);
              break;

            case 'flow':
              setFlows(prev => [...prev, data]);
              if (data.analytics) {
                setAnalytics(data.analytics);
              }
              break;

            case 'complete':
              setStatusMessage(data.message || 'Replay complete');
              if (data.analytics) {
                setAnalytics(data.analytics);
              }
              setIsComplete(true);
              isCompleteRef.current = true;   // update ref immediately
              setStatus('disconnected');
              break;

            case 'error':
              setError(data.detail || 'Unknown server error');
              setStatus('error');
              break;

            default:
              break;
          }
        } catch {
          // ignore non-JSON messages
        }
      };

      socket.onerror = () => {
        setStatus('error');
        setError('WebSocket connection error');
      };

      socket.onclose = (event) => {
        // Use the ref (not state) to avoid stale closure
        if (!event.wasClean && !isCompleteRef.current && reconnectAttempts.current < MAX_RECONNECT_ATTEMPTS) {
          setStatus('connecting');
          setStatusMessage(`Reconnecting (${reconnectAttempts.current + 1}/${MAX_RECONNECT_ATTEMPTS})...`);
          reconnectAttempts.current += 1;
          reconnectTimer.current = setTimeout(connect, RECONNECT_DELAY);
        } else if (isCompleteRef.current) {
          // Clean completion — do nothing, status already set
        } else if (!event.wasClean) {
          setStatus('error');
          setError('Connection lost');
        }
      };
    };

    connect();
  }, [cleanup]);

  const disconnect = useCallback(() => {
    isCompleteRef.current = true;  // prevent reconnect on manual disconnect
    cleanup();
    setStatus('disconnected');
    setStatusMessage('');
  }, [cleanup]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isCompleteRef.current = true;
      cleanup();
    };
  }, [cleanup]);

  return {
    status,
    flows,
    analytics,
    statusMessage,
    error,
    isComplete,
    startReplay,
    disconnect,
  };
}
