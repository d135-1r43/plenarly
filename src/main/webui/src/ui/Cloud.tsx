import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface Word { text: string; count: number }
interface Place { x: number; y: number; size: number; upright: boolean }

const FONT = "780 100px 'Archivo Variable', system-ui, sans-serif";
const COLOURS = 7;

/** The same word always keeps its direction, however the cloud grows around it. */
function hash(text: string) {
  let h = 2166136261;
  for (const c of text.toLowerCase()) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * Packs the words around the first one: each takes the free spot closest to the middle, on a spiral as wide as the
 * space. The result fills a space 100 high and 100 × aspect wide.
 */
function pack(words: Word[], aspect: number): Place[] {
  const pen = document.createElement('canvas').getContext('2d')!;
  pen.font = FONT;
  const most = Math.max(...words.map((w) => w.count));
  const boxes: { x: number; y: number; w: number; h: number; size: number; shift: number; upright: boolean }[] = [];
  for (const { text, count } of words) {
    const m = pen.measureText(text);
    // Whole phrases must not push all the others aside
    const size = Math.min(1 + 3.6 * (count / most) ** .85 + (count === most ? .8 : 0), Math.max(1, 2600 / m.width));
    const gap = .1 + .1 * size;
    const wide = m.width / 100 * size + gap * 1.4;
    const high = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 100 * size + gap;
    // From the middle of the line to the middle of the letters that are really there
    const shift = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent - m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 200 * size;
    const upright = count < most && text.length < 13 && hash(text) % 4 === 0;
    const [w, h] = upright ? [high, wide] : [wide, high];
    const start = hash(text) % 628 / 100;
    for (let turn = 0; ; turn += .12) {
      const x = Math.cos(start + turn) * turn * .11 * aspect;
      const y = Math.sin(start + turn) * turn * .11;
      if (boxes.some((b) => Math.abs(b.x - x) * 2 < b.w + w && Math.abs(b.y - y) * 2 < b.h + h)) continue;
      boxes.push({ x, y, w, h, size, shift, upright });
      break;
    }
  }
  const left = Math.min(...boxes.map((b) => b.x - b.w / 2));
  const right = Math.max(...boxes.map((b) => b.x + b.w / 2));
  const top = Math.min(...boxes.map((b) => b.y - b.h / 2));
  const bottom = Math.max(...boxes.map((b) => b.y + b.h / 2));
  // The first few words do not have to fill the wall
  const scale = Math.min(100 * aspect / (right - left), 100 / (bottom - top), 7);
  return boxes.map((b) => ({
    x: 50 * aspect + (b.x - (left + right) / 2 - (b.upright ? b.shift : 0)) * scale,
    y: 50 + (b.y - (top + bottom) / 2 - (b.upright ? 0 : b.shift)) * scale,
    size: b.size * scale,
    upright: b.upright,
  }));
}

export function Cloud({ words, title, children }: { words: Word[]; title: (w: Word) => string; children?: (w: Word) => ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  const [aspect, setAspect] = useState(0);
  const [fontFor, setFontFor] = useState<string | null>(null);
  const key = JSON.stringify(words.map((w) => [w.text, w.count]));
  const text = words.map((w) => w.text).join('');

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width && height) setAspect(Math.round(width / height * 20) / 20);
    });
    watch.observe(list.current!);
    return () => watch.disconnect();
  }, []);
  // Words are measured, so their font has to be there first; fonts.check() says so too early. If the font cannot be loaded, the next best one is measured.
  useLayoutEffect(() => {
    let current = true;
    document.fonts.load(FONT, text).catch(() => []).then(() => current && setFontFor(text));
    return () => { current = false; };
  }, [text]);

  // A word keeps the colour it came with; new ones take the colour used least
  const colours = useRef(new Map<string, number>());
  for (const w of words) {
    const id = w.text.toLowerCase();
    if (colours.current.has(id)) continue;
    const used = new Array<number>(COLOURS).fill(0);
    colours.current.forEach((c) => used[c]++);
    colours.current.set(id, used.indexOf(Math.min(...used)));
  }

  // `key` stands for the words, which are a new list with every message
  // oxlint-disable-next-line react/exhaustive-deps
  const places = useMemo(() => (aspect && fontFor !== null ? pack(words, aspect) : []), [key, aspect, fontFor]);
  const most = words[0]?.count;
  return (
    <ul className="cloud" ref={list}>
      {places.length === words.length && words.map((w, i) => {
        const { x, y, size, upright } = places[i];
        return (
          <li key={w.text.toLowerCase()} className={`vote${w.count === most ? 0 : 1 + colours.current.get(w.text.toLowerCase())!} ${upright ? 'upright' : ''}`}
            style={{ left: `${x}cqh`, top: `${y}cqh`, fontSize: `${size}cqh` }}>
            <span>{w.text}</span><small>{title(w)}</small>{children?.(w)}
          </li>
        );
      })}
    </ul>
  );
}
