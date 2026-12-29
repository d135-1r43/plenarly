import { useState } from 'react';
import { STEPS, type Results, type Slide } from '../api';
import { useLanguage } from '../i18n';

/** Where a value on the scale sits, in percent of the width: half a step of room on both sides. */
const at = (value: number) => (value - .5) / STEPS * 100;

/** Knots of a smooth curve through the values that never rises above or falls below them: [x, height, slope]. */
function knots(heights: number[]) {
  const points = [[.5, 0], ...heights.map((h, i) => [i + 1, h]), [STEPS + .5, 0]];
  const rise = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  return points.map(([x, y], i) => {
    const [a, b] = [rise[i - 1], rise[i]];
    // Flat on every hilltop, in every valley and at both ends
    return [at(x), y, a === undefined || b === undefined || a * b <= 0 ? 0 : 2 * a * b / (a + b) * STEPS / 100];
  });
}

/** The same curve twice: as a line for SVG and as the outline of the coloured area for CSS. */
function draw(heights: number[]) {
  const k = knots(heights);
  let line = `M${k[0][0]} ${100 - k[0][1]}`;
  const area = ['0% 100%'];
  for (let i = 1; i < k.length; i++) {
    const [[x0, y0, m0], [x1, y1, m1]] = [k[i - 1], k[i]];
    const third = (x1 - x0) / 3;
    const [c0, c1] = [y0 + m0 * third, y1 - m1 * third];
    line += `C${x0 + third} ${100 - c0} ${x1 - third} ${100 - c1} ${x1} ${100 - y1}`;
    for (let s = 1; s <= 12; s++) {
      const [p, q] = [s / 12, 1 - s / 12];
      area.push(`${x0 + (x1 - x0) * p}% ${100 - (q ** 3 * y0 + 3 * q * q * p * c0 + 3 * q * p * p * c1 + p ** 3 * y1)}%`);
    }
  }
  return { line, area: `polygon(${area.join(',')})` };
}

/** Averages that lie close together go above each other, so each one can be read. */
function lanes(means: number[]) {
  const taken: number[][] = [];
  return means.map((mean) => {
    let lane = 0;
    while (taken[lane]?.some((other) => Math.abs(other - mean) < .5)) lane++;
    (taken[lane] ??= []).push(mean);
    return lane;
  });
}

/** The figures behind the drawings of a rating, and which statement somebody points at. */
export function useRatings(slide: Slide, results: Results) {
  const { t: { slide: t } } = useLanguage();
  const [chosen, setChosen] = useState<number | null>(null);
  const rows = slide.options.map((statement, i) => {
    const spread = results.ratings?.[i]?.spread ?? Array<number>(STEPS).fill(0);
    const count = spread.reduce((a, b) => a + b, 0);
    const mean = count ? spread.reduce((sum, c, s) => sum + c * (s + 1), 0) / count : 0;
    const deviation = count ? Math.sqrt(spread.reduce((sum, c, s) => sum + c * (s + 1 - mean) ** 2, 0) / count) : 0;
    return { statement: statement || t.option(i + 1), spread, count, mean, deviation };
  });
  const short = (x: number) => x.toLocaleString(document.documentElement.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const state = (i: number) => (chosen === null ? '' : chosen === i ? 'chosen' : 'aside');
  const point = (i: number) => ({ onPointerEnter: () => setChosen(i), onPointerLeave: () => setChosen(null) });
  return { rows, short, state, point };
}

/** The statements with their averages. For screen readers they say everything the drawing shows. */
export function Statements({ slide, ratings: { rows, short, state, point } }: { slide: Slide; ratings: ReturnType<typeof useRatings> }) {
  const { t: { slide: t } } = useLanguage();
  return (
    <ul className="legend">
      {rows.map(({ statement, spread, count, mean, deviation }, i) => (
        <li key={i} className={state(i)} {...point(i)}>
          <i className={`key vote${i}`} aria-hidden="true" />
          <span className={slide.options[i] ? '' : 'faint'}>{statement}</span>
          <span className="value" role="img" aria-label={count ? [t.average(short(mean)), t.deviation(short(deviation)), ...spread.map((c, s) => t.step(s + 1, t.votes(c)))].join(', ') : t.votes(0)}><span>{count ? short(mean) : '–'}</span></span>
        </li>
      ))}
    </ul>
  );
}

/** How the statements were rated: one curve each over the scale, with its average, and its standard deviation on pointing at it. */
export function Curves({ slide, results }: { slide: Slide; results: Results }) {
  const ratings = useRatings(slide, results);
  const { rows, short, state, point } = ratings;
  const highest = Math.max(...rows.flatMap((r) => r.spread.map((c) => c / (r.count || 1)))) || 1;
  const lane = lanes(rows.map((r) => r.mean));
  return (
    <div className="curves">
      <div className="graph">
        <div className="plot">
          {rows.map(({ spread, count }, i) => {
            const { line, area } = draw(spread.map((c) => c / (count || 1) / highest * 96));
            const d = { d: `path("${line}")` } as React.CSSProperties;
            return (
              <div key={i} className={`curve vote${i} ${state(i)}`} aria-hidden="true">
                <i style={{ clipPath: area }} />
                <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={line} style={d} /><path className="reach" d={line} style={d} {...point(i)} /></svg>
              </div>
            );
          })}
          {rows.map(({ count, mean, deviation }, i) => {
            const from = at(Math.max(1, mean - deviation));
            const to = at(Math.min(STEPS, mean + deviation));
            return count > 0 && (
              <div key={i} className={`average vote${i} ${state(i)}`} aria-hidden="true" style={{ '--lane': lane[i] } as React.CSSProperties}>
                <span className="deviation" style={{ left: `${from}%`, width: `${to - from}%` }} />
                <strong style={{ left: `${at(mean)}%` }} {...point(i)}>{short(mean)}</strong>
                <small style={{ left: `${at(mean)}%` }}>σ = {short(deviation)}</small>
              </div>
            );
          })}
        </div>
        <div className="axis">
          {Array.from({ length: STEPS }, (_, s) => <b key={s} style={{ left: `${at(s + 1)}%` }}>{s + 1}</b>)}
          <span>{slide.low}</span><span>{slide.high}</span>
        </div>
      </div>
      <Statements slide={slide} ratings={ratings} />
    </div>
  );
}
