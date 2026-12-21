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
  const height = 224;
  const padL = 44;
  const padR = 32;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const dataMax = Math.max(...points.map((p) => p.fillRatio), 0.75);
  const maxY = Math.ceil(dataMax * 4) / 4; // round up to nearest 25%
  const xFor = (i: number) => padL + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const yFor = (v: number) => padT + innerH - (Math.min(maxY, Math.max(0, v)) / maxY) * innerH;

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.fillRatio).toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${xFor(points.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
  const thresholdY = yFor(0.25);
  const step = maxY > 1.25 ? 0.5 : 0.25;
  const yTicks: number[] = [];
  for (let v = 0; v <= maxY + 0.001; v += step) {
    yTicks.push(Math.round(v * 100) / 100);
  }

  return (
    <div className="chart-wrap">
      <div className="chart-legend" aria-hidden="true">
        <span className="chart-legend-item">
          <i className="swatch-line" /> Fill Ratio (%)
        </span>
        <span className="chart-legend-item">
          <i className="swatch-dash" /> {thresholdLabel}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} direction="ltr" role="img" aria-label="Fill ratio trajectory">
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

        <path d={areaPath} fill="url(#fillGrad)" />
        <path d={linePath} fill="none" stroke="#14b8a6" strokeWidth="2.5" strokeLinejoin="round" />

        {points.map((p, i) => (
          <circle key={p.date} cx={xFor(i)} cy={yFor(p.fillRatio)} r="2.8" fill="#2dd4bf">
            <title>
              {p.date}: {(p.fillRatio * 100).toFixed(1)}%
            </title>
          </circle>
        ))}

        {points
          .filter((_, i) => i === 0 || i === Math.floor(points.length / 2) || i === points.length - 1)
          .map((p) => {
            const idx = points.indexOf(p);
            const anchor = idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle";
            return (
              <text key={p.date} x={xFor(idx)} y={height - 8} textAnchor={anchor} className="axis-label">
                {p.date.slice(0, 7)}
              </text>
            );
          })}
      </svg>
    </div>
  );
}
