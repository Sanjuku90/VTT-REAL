import type { RefObject } from 'react';

export interface TrailMinimapData {
  points: Array<{ x: number; y: number; progress: number }>;
  rivers: Array<{ points: Array<{ x: number; y: number }> }>;
  bridges: Array<{ x: number; y: number; progress: number }>;
  crossings: Array<{ x: number; y: number }>;
  checkpoints: Array<{ x: number; y: number }>;
}

interface TrailMinimapProps {
  data: TrailMinimapData;
  riderDotRef: RefObject<SVGCircleElement | null>;
  ghostDotRef: RefObject<SVGCircleElement | null>;
}

export function TrailMinimap({ data, riderDotRef, ghostDotRef }: TrailMinimapProps) {
  if (data.points.length < 2) return null;

  const trailPath = data.points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');

  return (
    <svg
      viewBox="0 0 100 100"
      className="h-16 w-12 overflow-visible sm:h-20 sm:w-16"
      aria-label="Minicarte du parcours"
      style={{ filter: 'drop-shadow(0 2px 5px rgba(8, 12, 10, 0.72))' }}
    >
      {/* Winding alpine side rivers */}
      {data.rivers.map((rv, idx) => (
        <path
          key={idx}
          d={rv.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
          fill="none"
          stroke="rgba(79, 178, 224, 0.62)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      ))}

      {/* Main sinuous 3.2 km trail line */}
      <path
        d={trailPath}
        fill="none"
        stroke="rgba(246, 241, 231, 0.72)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Shallow fordable stream crossings */}
      {data.crossings.map((c, idx) => (
        <circle
          key={idx}
          cx={c.x}
          cy={c.y}
          r="2.4"
          fill="#4FB2E0"
          stroke="#131B18"
          strokeWidth="0.9"
        />
      ))}

      {/* Timber bridges */}
      {data.bridges.map((b, idx) => (
        <rect
          key={idx}
          x={b.x - 3.6}
          y={b.y - 1.4}
          width="7.2"
          height="2.8"
          rx="1"
          fill="#D99B2B"
        />
      ))}

      {/* Checkpoint dots */}
      {data.checkpoints.map((cp, idx) => (
        <circle key={idx} cx={cp.x} cy={cp.y} r="1.9" fill="#52C77C" />
      ))}

      {/* Ghost dot */}
      <circle
        ref={ghostDotRef}
        cx={data.points[0].x}
        cy={data.points[0].y}
        r="3.2"
        fill="#8BE4E2"
        opacity="0"
      />

      {/* Live player position dot */}
      <circle
        ref={riderDotRef}
        cx={data.points[0].x}
        cy={data.points[0].y}
        r="3.8"
        fill="#E8632B"
        stroke="#F6F1E7"
        strokeWidth="1.2"
      />
    </svg>
  );
}
