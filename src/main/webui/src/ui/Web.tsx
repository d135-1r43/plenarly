import type { CSSProperties } from 'react';
import { STEPS, type Results, type Slide } from '../api';
import { Statements, useRatings } from './Curves';

/** The averages as a spider's web: a thread for every statement, from the middle to the best rating at the rim. Needs three of them. */
export function Web({ slide, results }: { slide: Slide; results: Results }) {
  const ratings = useRatings(slide, results);
  const { rows, short, state, point } = ratings;
  const apart = 2 * Math.PI / rows.length;
  // Turned so that no thread goes straight up or down: height is scarce on a slide, and beside the web there is room for the statements
  const start = apart / (rows.length % 2 ? 4 : 2);
  const threads = rows.map((_, i) => {
    const angle = start + i * apart;
    return [Math.sin(angle), -Math.cos(angle)];
  });
  /** In percent of the web. 1 is the innermost ring, so the middle itself stands for no answers. */
  const place = (i: number, value: number) => threads[i].map((d) => 50 + d * value / STEPS * 50);
  const ring = (value: number) => threads.map((_, i) => place(i, value).join(' ')).join('L');
  const shape = `M${rows.map((r, i) => place(i, r.mean).join(' ')).join('L')}Z`;
  const outline = rows.map((r, i) => place(i, r.mean).map((x) => `${x}%`).join(' ')).join(',');
  const rated = rows.some((r) => r.count > 0);
  // The figures of the scale stand between the first thread and the last, where no dot can cover them
  const between = start - apart / 2;
  return (
    <div className="webbed"><div className="spun">
      <div className="webside">
        <div className="web" aria-hidden="true"><div className="net" style={{ '--tall': Math.max(...threads.map(([, y]) => Math.abs(y))) } as CSSProperties}>
          <svg viewBox="0 0 100 100">
            {Array.from({ length: STEPS }, (_, s) => <path key={s} className="ring" d={`M${ring(s + 1)}Z`} />)}
            {threads.map((_, i) => <path key={i} className={`thread vote${i} ${state(i)}`} d={`M50 50L${place(i, STEPS).join(' ')}`} />)}
          </svg>
          {rated && <div className="woven">
            <i style={{ clipPath: `polygon(${outline})` }} />
            <svg viewBox="0 0 100 100"><path d={shape} style={{ d: `path("${shape}")` } as CSSProperties} /></svg>
          </div>}
          {Array.from({ length: STEPS }, (_, s) => {
            const far = (s + 1) / STEPS * 50 * Math.cos(apart / 2);
            return <b key={s} style={{ left: `${50 + Math.sin(between) * far}%`, top: `${50 - Math.cos(between) * far}%` }}>{s + 1}</b>;
          })}
          <svg viewBox="0 0 100 100">
            {rows.map(({ count, mean, deviation }, i) => count > 0 && (
              <path key={i} className={`deviation ${state(i)}`} d={`M${place(i, Math.max(1, mean - deviation)).join(' ')}L${place(i, Math.min(STEPS, mean + deviation)).join(' ')}`} />
            ))}
          </svg>
          {rows.map(({ count, mean, deviation }, i) => {
            const [left, top] = place(i, mean).map((x) => `${x}%`);
            return count > 0 && (
              <div key={i} className={`knot vote${i} ${state(i)}`} style={{ left, top }}>
                <i {...point(i)} /><small>σ = {short(deviation)}</small>
              </div>
            );
          })}
          {rows.map(({ statement, count, mean }, i) => {
            const [x, y] = threads[i];
            return (
              <span key={i} className={`spoke ${y > .5 ? 'low' : ''} ${slide.options[i] ? '' : 'faint'} ${state(i)}`} {...point(i)}
                style={{ '--x': x, '--y': y, '--side': Math.sign(x), translate: x > 0 ? '0 -50%' : '-100% -50%', textAlign: x > 0 ? 'left' : 'right' } as CSSProperties}>{statement}{count > 0 && <b className={`vote${i}`}>{short(mean)}</b>}</span>
            );
          })}
        </div></div>
        {(slide.low || slide.high) && <p className="scale-ends">{slide.low && <span><b>1</b> {slide.low}</span>}{slide.high && <span><b>{STEPS}</b> {slide.high}</span>}</p>}
      </div>
      <Statements slide={slide} ratings={ratings} />
    </div></div>
  );
}
