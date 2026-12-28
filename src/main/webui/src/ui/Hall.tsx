import type { ReactNode } from 'react';

interface Seat { x: number; y: number }

/** Seats in a semicircle, from the left side of the hall to the right, so that neighbours in the list sit together. */
export function plan(total: number): { seats: Seat[]; radius: number } {
  const rows = Math.max(3, Math.round(Math.sqrt(total / 2.7)));
  const inner = 0.46;
  const radii = Array.from({ length: rows }, (_, i) => inner + ((1 - inner) * i) / (rows - 1));
  const sum = radii.reduce((a, b) => a + b, 0);
  let left = total;
  const seats = radii.flatMap((r, row) => {
    const count = row === rows - 1 ? left : Math.round((total * r) / sum);
    left -= count;
    return Array.from({ length: count }, (_, i) => {
      const angle = Math.PI * (1 - (count === 1 ? 0.5 : i / (count - 1)));
      return { angle, r, x: r * Math.cos(angle), y: -r * Math.sin(angle) };
    });
  });
  seats.sort((a, b) => b.angle - a.angle || a.r - b.r);
  const widest = Math.max(1, Math.round((total * 1) / sum) - 1);
  return { seats, radius: Math.min((1 - inner) / (rows - 1), Math.PI / widest) * 0.37 };
}

/** An assembly seen from above. `seatClass` says who sits where. */
export function Hall({ total, seatClass, label, children }: { total: number; seatClass: (index: number) => string; label: string; children?: ReactNode }) {
  const { seats, radius } = plan(total);
  return (
    <div className="hall">
      <svg viewBox="-1.06 -1.06 2.12 1.12" role="img" aria-label={label}>
        {seats.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={radius} className={`seat ${seatClass(i)}`} />)}
      </svg>
      <div className="well">{children}</div>
    </div>
  );
}

/** Spreads arriving people over the hall instead of filling it from one side. Always the same order. */
export function arrivals(total: number) {
  const order = Array.from({ length: total }, (_, i) => i);
  let seed = 7;
  for (let i = total - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const place = new Array<number>(total);
  order.forEach((seat, n) => { place[seat] = n; });
  return place;
}
