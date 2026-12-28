import { useId, type ReactNode } from 'react';

// In hundreds, because browsers measure the length of tiny arcs far too roughly
const OUTER = 100;
const INNER = 52;
const MIDDLE = (OUTER + INNER) / 2;
const ARC = `M${-MIDDLE} 0A${MIDDLE} ${MIDDLE} 0 0 1 ${MIDDLE} 0`;
const GAP = 2.2;

interface Props {
  /** How many people fit in. What the groups leave over stays pale. */
  total: number;
  /** From left to right. `name` is the class that brings the colour. */
  groups: { name: string; count: number; state?: string }[];
  label: string;
  children?: ReactNode;
}

/** An assembly, reduced to a half circle in which every group takes its share. */
export function Hall({ total, groups, label, children }: Props) {
  // Several halls can be on one page
  const id = useId().replace(/\W/g, '');
  let seated = 0;
  const shares = groups.map(({ name, count, state }) => {
    const from = seated / (total || 1);
    seated += count;
    return { name, state, from, to: seated / (total || 1) };
  });
  return (
    <div className="hall">
      <svg viewBox="-109 -109 218 111" role="img" aria-label={label}>
        <defs>
          {/* The colours of the sunrise, for a hall in which nobody has voted yet */}
          <linearGradient id={`dawn${id}`} gradientUnits="userSpaceOnUse" x1={-OUTER} x2={OUTER}>
            <stop stopColor="#4f6fc4" /><stop offset=".33" stopColor="#a24a93" /><stop offset=".67" stopColor="#c43d1c" /><stop offset="1" stopColor="#e88a4f" />
          </linearGradient>
          {/* The gaps are cut out as strips, so that they are equally wide from the inside to the outside */}
          <mask id={`gaps${id}`} maskUnits="userSpaceOnUse" x="-109" y="-109" width="218" height="111">
            <rect x="-109" y="-109" width="218" height="111" fill="#fff" />
            {shares.map(({ name, to }) => (
              <rect key={name} className="gap-cut" x="-110" y={-GAP / 2} width={110 - INNER + 5} height={GAP} style={{ transform: `rotate(${to * 180}deg)`, opacity: to > 0 && to < 1 ? 1 : 0 }} />
            ))}
          </mask>
        </defs>
        <g mask={`url(#gaps${id})`} fill="none" strokeWidth={OUTER - INNER}>
          <path className="empty" d={ARC} pathLength={1} style={{ strokeDasharray: '1 2', strokeDashoffset: -(seated / (total || 1)) }} />
          {shares.map(({ name, state, from, to }) => (
            <path key={name} className={`share ${name} ${state ?? ''}`} data-group={name} d={ARC} pathLength={1} style={{ strokeDasharray: `${to - from} 2`, strokeDashoffset: -from, stroke: name === 'taken' ? `url(#dawn${id})` : undefined }} />
          ))}
        </g>
      </svg>
      <div className="well">{children}</div>
    </div>
  );
}
