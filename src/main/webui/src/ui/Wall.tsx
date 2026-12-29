import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * Answers as they come in, the newest on top. Every card keeps its column: a new one lands on the shortest, and only that column
 * moves down. Where the next ones will land, skeletons show that somebody is typing.
 */
export function Wall({ entries, typing, children }: { entries: { id: number; text: string }[]; typing: number; children: (entry: { id: number; text: string }) => ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  const few = entries.length < 5;
  const most = few ? 2 : 3;
  const arrange = () => {
    const ul = list.current;
    if (!ul?.clientWidth) return;
    const em = parseFloat(getComputedStyle(ul).fontSize);
    const gap = 0.7 * em;
    const columns = Math.max(1, Math.min(most, Math.floor((ul.clientWidth + gap) / (13 * em + gap))));
    const width = (ul.clientWidth - gap * (columns - 1)) / columns;
    const cards = [...ul.children] as HTMLElement[];
    for (const card of cards) card.style.width = `${width}px`;
    const sizes = cards.map((card) => card.offsetHeight);
    // From the oldest, at the end, to the newest, so that earlier decisions stay as they are
    const stacks = Array.from({ length: columns }, () => ({ height: 0, cards: [] as number[] }));
    for (let i = cards.length - 1; i >= 0; i--) {
      const stack = stacks.reduce((a, b) => (b.height < a.height - 1 ? b : a));
      stack.cards.unshift(i);
      stack.height += sizes[i] + gap;
    }
    stacks.forEach((stack, column) => {
      let top = 0;
      for (const i of stack.cards) {
        cards[i].style.translate = `${column * (width + gap)}px ${top}px`;
        top += sizes[i] + gap;
      }
    });
    ul.style.height = `${Math.max(0, ...stacks.map((s) => s.height - gap))}px`;
    // New cards appear in their place; only from now on they glide
    void ul.offsetHeight;
    for (const card of cards) card.dataset.placed = '';
  };
  const latest = useRef(arrange);
  latest.current = arrange;
  useLayoutEffect(arrange);
  useEffect(() => {
    const watch = new ResizeObserver(() => latest.current());
    // Its height is our own doing
    watch.observe(list.current!.parentElement!);
    document.fonts.ready.then(() => latest.current());
    return () => watch.disconnect();
  }, []);
  const size = few ? 'few' : entries.length > 12 ? 'many' : '';
  return (
    <div className="entries wall"><ul ref={list} className={size}>
      {/* One row at most, or they would push the answers off the screen; the line below has the exact number.
          Counted on from the answers: when one arrives, the skeleton in its place goes and the others stay */}
      {Array.from({ length: Math.min(typing, most) }, (_, i) => <li key={`typing${entries.length + i}`} className="skeleton" aria-hidden="true"><i /><i /></li>).reverse()}
      {entries.map((e) => <li key={e.id} data-card={e.id} className={`vote${Math.abs(e.id) % 8}`}>{children(e)}</li>)}
    </ul></div>
  );
}
