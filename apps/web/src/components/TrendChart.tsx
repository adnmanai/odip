export interface TrendPoint {
  date: string;
  fillRatio: number;
}

interface TrendChartProps {
  points: TrendPoint[];
  thresholdLabel: string;
}

export function TrendChart({ points, thresholdLabel }: TrendChartProps) {
  if (points.length === 0) return null;

  const width = 760;
  const height = 220;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxY = 0.85;
  const xFor = (i: number) => padL + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const yFor = (v: number) => padT + innerH - (Math.min(maxY, Math.max(0, v)) / maxY) * innerH;

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.fillRatio).toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${xFor(points.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
  const thresholdY = yFor(0.25);
  const yTicks = [0, 0.25, 0.5, 0.75];

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Fill ratio trajectory">
        <defs>
          <linearGradient id="fillGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {yTicks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              y1={yFor(t)}
              x2={width - padR}
              y2={yFor(t)}
              className="grid-line"
            />
            <text x={padL - 8} y={yFor(t) + 4} textAnchor="end" className="axis-label">
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}

        <line
          x1={padL}
          y1={thresholdY}
          x2={width - padR}
          y2={thresholdY}
          className="threshold-line"
        />
        <text x={width - padR} y={thresholdY - 6} textAnchor="end" className="threshold-label">
          {thresholdLabel}
        </text>

        <path d={areaPath} fill="url(#fillGrad)" />
        <path d={linePath} fill="none" stroke="#14b8a6" strokeWidth="2.5" strokeLinejoin="round" />

        {points.map((p, i) => (
          <circle key={p.date} cx={xFor(i)} cy={yFor(p.fillRatio)} r="3" fill="#2dd4bf">
            <title>
              {p.date}: {(p.fillRatio * 100).toFixed(1)}%
            </title>
          </circle>
        ))}

        {points
          .filter((_, i) => i === 0 || i === Math.floor(points.length / 2) || i === points.length - 1)
          .map((p) => {
            const idx = points.indexOf(p);
            return (
              <text key={p.date} x={xFor(idx)} y={height - 8} textAnchor="middle" className="axis-label">
                {p.date.slice(0, 7)}
              </text>
            );
          })}
      </svg>
    </div>
  );
}
