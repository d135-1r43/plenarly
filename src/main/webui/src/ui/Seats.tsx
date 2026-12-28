import type { CSSProperties, ReactNode } from 'react';

const OUTER = 98;
/** More dots than this can no longer be told apart. */
const MOST = 300;

interface Seat { x: number; y: number; angle: number }

/** Places on a half circle, in as few rows as they fit into, ordered from left to right. */
function arrange(seats: number): { places: Seat[]; radius: number } {
  // A handful of big dots needs more room for the number in the middle
  const inner = seats <= 16 ? 66 : 54;
  let rows = 2;
  let pitch = 0;
  let radii: number[] = [];
  for (; ; rows++) {
    pitch = (OUTER - inner) / (rows - 1);
    radii = Array.from({ length: rows }, (_, i) => inner + i * pitch);
    if (radii.reduce((sum, r) => sum + Math.floor((Math.PI * r) / pitch) + 1, 0) >= seats) break;
  }
  // Longer rows get more seats, so that the dots are equally dense everywhere
  const length = radii.reduce((a, b) => a + b);
  let before = 0;
  let along = 0;
  const places = radii.flatMap((r) => {
    along += r;
    const until = Math.round((seats * along) / length);
    const count = until - before;
    before = until;
    return Array.from({ length: count }, (_, i) => {
      const angle = count === 1 ? Math.PI / 2 : (Math.PI * i) / (count - 1);
      return { x: -r * Math.cos(angle), y: -r * Math.sin(angle), angle };
    });
  });
  // Rounded, because the seats at both ends are meant to be at the very same angle
  places.sort((a, b) => Math.round((a.angle - b.angle) * 1e6) || a.x - b.x);
  return { places, radius: Math.min(pitch * 0.4, seats <= 16 ? 10 : 7.5) };
}

/** How many votes one dot stands for. */
export const votesPerDot = (total: number) => Math.max(1, Math.ceil(total / MOST));

interface Props {
  /** Everyone who could vote. Those who haven't stay pale. */
  total: number;
  groups: { name: string; count: number; state?: string }[];
  label: string;
  children?: ReactNode;
}

/** The assembly from the logo: one dot for every vote. */
export function Seats({ total, groups, label, children }: Props) {
  const per = votesPerDot(total);
  // An empty hall, while nobody is there yet
  const { places, radius } = arrange(total ? Math.ceil(total / per) : 40);
  const ends = groups.map((_, i) => Math.round(groups.slice(0, i + 1).reduce((sum, g) => sum + g.count, 0) / per));
  return (
    <div className="seats">
      <svg viewBox="-107 -107 214 116" role="img" aria-label={label}>
        {places.map(({ x, y }, i) => {
          const g = ends.findIndex((end) => i < end);
          const group = groups[g];
          // Its dots rise one after the other, but all of them within a quarter of a second
          const from = ends[g - 1] ?? 0;
          const wave = group?.state === 'picked' ? Math.round(((i - from) / (ends[g] - from)) * 250) : 0;
          return <circle key={i} className={group ? `${group.name} ${group.state ?? ''}` : 'vacant'} data-group={group?.name} style={{ '--wave': `${wave}ms` } as CSSProperties} cx={x.toFixed(2)} cy={y.toFixed(2)} r={radius.toFixed(2)} />;
        })}
      </svg>
      <div className="well">{children}</div>
    </div>
  );
}
