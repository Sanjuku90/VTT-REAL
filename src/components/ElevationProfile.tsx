import type { RefObject } from 'react';

export interface ElevationProfileData {
  elevations: number[];
  ramps: number[];
  mudZones: Array<[number, number]>;
  forks: number[];
}

interface ElevationProfileProps {
  data: ElevationProfileData;
  riderDotRef: RefObject<SVGCircleElement | null>;
  ghostDotRef: RefObject<SVGCircleElement | null>;
}

export function ElevationProfile({ data, riderDotRef, ghostDotRef }: ElevationProfileProps) {
  const width = 188;
  const height = 34;
  const padX = 5;
  const padY = 5;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const elevs = data.elevations;
  const minE = Math.min(...elevs);
  const maxE = Math.max(...elevs, minE + 1);
  const spanE = maxE - minE;

  const toXY = (frac: number, elev: number): [number, number] => [
    padX + frac * innerW,
    padY + (1 - (elev - minE) / spanE) * innerH,
  ];

  const points = elevs
    .map((e, i) => {
      const [x, y] = toXY(i / Math.max(1, elevs.length - 1), e);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const firstY = toXY(0, elevs[0] ?? maxE)[1];
  const areaPoints = `${padX},${height - 2} ${points} ${width - padX},${height - 2}`;

  const sampleElev = (frac: number) => {
    const idx = Math.max(0, Math.min(elevs.length - 1, Math.round(frac * (elevs.length - 1))));
    return elevs[idx] ?? minE;
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-8 w-44 rounded-md bg-[#121B17]/78 sm:w-48"
      style={{ border: '1px solid rgba(246,241,231,0.14)' }}
      aria-label="Profil de dénivelé de la piste"
    >
      <polygon points={areaPoints} fill="rgba(232,99,43,0.18)" />
      {data.mudZones.map(([a, b], i) => {
        const x1 = padX + a * innerW;
        const x2 = padX + b * innerW;
        return (
          <rect
            key={i}
            x={x1}
            y={height - 4}
            width={Math.max(2, x2 - x1)}
            height={3}
            fill="#8D613E"
            opacity="0.85"
          />
        );
      })}
      <polyline points={points} fill="none" stroke="rgba(246,241,231,0.68)" strokeWidth="1.5" />
      {data.ramps.map((f, i) => {
        const [x, y] = toXY(f, sampleElev(f));
        return <circle key={`r-${i}`} cx={x} cy={y} r="1.4" fill="#E6B34B" opacity="0.9" />;
      })}
      {data.forks.map((f, i) => {
        const [x, y] = toXY(f, sampleElev(f));
        return <line key={`f-${i}`} x1={x} y1={Math.max(2, y - 6)} x2={x} y2={Math.min(height - 2, y + 4)} stroke="#52C77C" strokeWidth="1.4" />;
      })}
      {/* Ghost dot (hidden when inactive) */}
      <circle
        ref={ghostDotRef}
        cx={padX}
        cy={firstY}
        r="2.4"
        fill="#8BE4E2"
        opacity="0"
      />
      {/* Live player dot */}
      <circle
        ref={riderDotRef}
        cx={padX}
        cy={firstY}
        r="3.2"
        fill="#E8632B"
        stroke="#F6F1E7"
        strokeWidth="1.2"
      />
    </svg>
  );
}
