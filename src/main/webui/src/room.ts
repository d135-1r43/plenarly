import { useCallback, useEffect, useRef, useState } from 'react';

const FINAL = new Set(['no-session', 'not-presenter', 'invited-only']);

/** Keeps a socket to one session open. `hello` is sent again after every reconnect. */
export function useRoom<View>(code: string | undefined, hello: object | null) {
  const [view, setView] = useState<View | null>(null);
  /** `n` tells two equal problems in a row apart. */
  const [problem, setProblem] = useState<{ reason: string; n: number } | null>(null);
  const [ended, setEnded] = useState(false);
  const [online, setOnline] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const greeting = hello ? JSON.stringify(hello) : null;

  useEffect(() => {
    if (!code || !greeting) return;
    let stopped = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout>;

    const connect = () => {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${scheme}://${location.host}/ws/${encodeURIComponent(code)}`);
      socket.current = ws;
      ws.onopen = () => {
        retry = 0;
        setOnline(true);
        ws.send(greeting);
      };
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.t === 'problem') {
          if (FINAL.has(message.reason)) stopped = true;
          setProblem((p) => ({ reason: message.reason, n: (p?.n ?? 0) + 1 }));
        } else if (message.t === 'ended') {
          stopped = true;
          setEnded(true);
        } else {
          setView(message);
        }
      };
      ws.onclose = () => {
        setOnline(false);
        // Spread out, so that a whole audience doesn't come back in the same instant
        if (!stopped) timer = setTimeout(connect, Math.min(5000, 300 * 2 ** retry++) * (0.6 + Math.random() * 0.8));
      };
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      const ws = socket.current;
      if (ws) {
        ws.onmessage = ws.onclose = null;
        ws.onopen = () => ws.close();
        if (ws.readyState === WebSocket.OPEN) ws.close();
      }
    };
  }, [code, greeting]);

  const send = useCallback((message: object) => {
    if (socket.current?.readyState !== WebSocket.OPEN) return false;
    socket.current.send(JSON.stringify(message));
    return true;
  }, []);
  const dismiss = useCallback(() => setProblem(null), []);

  return { view, problem, dismiss, ended, online, send };
}
