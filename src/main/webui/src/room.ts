import { useCallback, useEffect, useRef, useState } from 'react';

/** What browsers may send; see ClientMessage and Rooms on the server. */
export type Hello = { t: 'join'; participant: string; ticket?: string } | { t: 'present'; key: string };
/** `asked` is the number that came with the slide. Without it the server refuses the answer. */
type Answer = { t: 'answer'; slide: string; asked: number } & (
  { picks: number[] } | { ratings: (number | null)[] } | { text: string } | { ballot: number[]; ideas?: number[] });
export type FromAudience = Answer | { t: 'typing'; slide: string; on: boolean } | { t: 'ask'; text: string } | { t: 'vote'; id: number; on: boolean };
export type FromPresenter =
  | { t: 'go'; index: number } | { t: 'next' } | { t: 'step'; slide: string; index: number } | { t: 'reveal' | 'qa'; on: boolean }
  | { t: 'mark'; id: number; state: 'OPEN' | 'ANSWERED' | 'HIDDEN' } | { t: 'hide-text'; id: number } | { t: 'hide-word'; slide: string; text: string }
  | { t: 'end' } | { t: 'bots'; count: number };
/** False when there is no connection. */
export type Send<Message> = (message: Message) => boolean;

const FINAL = new Set(['no-session', 'not-presenter', 'invited-only', 'full', 'wrong-codes']);
const SHOWN_MS = 6000;

/** Calls `again` whenever a lost connection is back, after the greeting. */
export function useReconnect(online: boolean, again: () => void) {
  const latest = useRef(again);
  useEffect(() => { latest.current = again; });
  useEffect(() => { if (online) latest.current(); }, [online]);
}

/** Keeps a socket to one session open. `hello` is sent again after every reconnect. A `problem` goes away by itself, unless it is final. */
export function useRoom<View, Message>(code: string | undefined, hello: Hello | null) {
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

  useEffect(() => {
    if (!problem || FINAL.has(problem.reason)) return;
    const id = setTimeout(() => setProblem(null), SHOWN_MS);
    return () => clearTimeout(id);
  }, [problem]);

  const send: Send<Message> = useCallback((message) => {
    if (socket.current?.readyState !== WebSocket.OPEN) return false;
    socket.current.send(JSON.stringify(message));
    return true;
  }, []);

  return { view, problem, ended, online, send };
}
