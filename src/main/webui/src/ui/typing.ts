import { useCallback, useEffect, useRef } from 'react';

/** Less than the server waits before it stops counting somebody; see Rooms. */
const REPEAT = 5000;
const PAUSE = 5000;

/** Tells the room that somebody is typing, not what. Call it at every change, with false once the field is empty. */
export function useTyping(tell: (on: boolean) => void) {
  const latest = useRef(tell);
  latest.current = tell;
  const told = useRef(0);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const typing = useCallback((on: boolean) => {
    clearTimeout(pause.current);
    if (on) {
      if (Date.now() - told.current > REPEAT) {
        told.current = Date.now();
        latest.current(true);
      }
      pause.current = setTimeout(() => typing(false), PAUSE);
    } else if (told.current) {
      told.current = 0;
      latest.current(false);
    }
  }, []);
  useEffect(() => () => typing(false), [typing]);
  return typing;
}
