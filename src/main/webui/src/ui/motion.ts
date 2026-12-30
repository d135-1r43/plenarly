import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** True for people who asked their device for less movement. The style sheet switches its own part off as well. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from the last number to the next one, in step with the bars. */
export function useRolling(to: number, ms = 600) {
  const [shown, setShown] = useState(() => (calm() ? to : 0));
  const now = useRef(shown);
  useEffect(() => {
    const from = now.current;
    if (calm() || from === to) {
      now.current = to;
      setShown(to);
      return;
    }
    let frame = 0;
    let start = 0;
    const step = (time: number) => {
      start ||= time;
      const part = Math.min(1, (time - start) / ms);
      now.current = part === 1 ? to : from + (to - from) * (1 - (1 - part) ** 3);
      setShown(now.current);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Browsers stop drawing hidden or covered windows; the right number has to be there all the same
    const end = setTimeout(() => {
      cancelAnimationFrame(frame);
      now.current = to;
      setShown(to);
    }, ms + 100);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(end);
    };
  }, [to, ms]);
  return shown;
}

/** Entries of a list glide to their new place when the order changes. */
export function useShuffle<T extends HTMLElement>() {
  const list = useRef<T>(null);
  const places = useRef(new WeakMap<Element, number>());
  useLayoutEffect(() => {
    for (const entry of list.current?.children ?? []) {
      // Hidden lists have no places
      if (!(entry as HTMLElement).offsetParent) continue;
      const top = (entry as HTMLElement).offsetTop;
      const before = places.current.get(entry);
      places.current.set(entry, top);
      if (before !== undefined && before !== top && !calm()) {
        entry.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      }
    }
  });
  return list;
}
