import { useEffect, useMemo, useState } from "react";
import type { Locale } from "../i18n";
import type { AgriOasesDataset } from "../types";

interface OasesPanelProps {
  locale: Locale;
}

function SimpleLineSvg({
  points,
  color,
  unit,
}: {
  points: { label: string; value: number }[];
  color: string;
  unit: string;
}) {
  if (points.length === 0) return null;
  const width = 760;
  const height = 185;
  const padL = 56;
  const padR = 24;
  const padT = 16;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const vals = points.map((p) => p.value);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = maxV - minV || 1;
  const padMin = minV - span * 0.1;
  const padMax = maxV + span * 0.1;

  const xFor = (i: number) =>
    padL + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const yFor = (v: number) => padT + innerH - ((v - padMin) / (padMax - padMin)) * innerH;

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.value).toFixed(1)}`)
    .join(" ");

  const ticks = [padMin, (padMin + padMax) / 2, padMax];

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} direction="ltr" role="img">
        {ticks.map((t, idx) => (
          <g key={idx}>
            <line x1={padL} y1={yFor(t)} x2={width - padR} y2={yFor(t)} className="grid-line" />
            <text x={padL - 8} y={yFor(t) + 4} textAnchor="end" className="axis-label">
              {Math.abs(t) >= 1000 ? `${(t / 1000).toFixed(0)}k` : t.toFixed(1)}
            </text>
          </g>
        ))}
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={p.label} cx={xFor(i)} cy={yFor(p.value)} r="2.6" fill={color}>
            <title>
              {p.label}: {p.value.toLocaleString()} {unit}
            </title>
          </circle>
        ))}
        {[0, Math.floor(points.length / 2), points.length - 1].map((idx) => (
          <text
            key={points[idx].label}
            x={xFor(idx)}
            y={height - 6}
            textAnchor={idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle"}
            className="axis-label"
          >
            {points[idx].label}
          </text>
        ))}
      </svg>
    </div>
  );
}

export function OasesPanel({ locale }: OasesPanelProps) {
  const [data, setData] = useState<AgriOasesDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gov, setGov] = useState<string>("Tozeur");

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/agri_oases_tn.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<AgriOasesDataset>;
      })
      .then((d) => setData(d))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    return data.records
      .filter((r) => r.admin_level_1 === gov)
      .sort((a, b) => a.year - b.year);
  }, [data, gov]);

  const latest = rows[rows.length - 1] ?? null;

  const title =
    locale === "ar"
      ? "واحات التمور والمائدة المائية (2002–2024)"
      : locale === "fr"
        ? "Oasis de dattes & nappes phréatiques (2002–2024)"
        : "Date Palm Oases & Aquifer Watch (2002–2024)";

  if (error) {
    return (
      <div className="error-banner" role="alert">
        {error}
      </div>
    );
  }
  if (!data) return <p className="loading">Loading agri_oases_v1…</p>;

  return (
    <div className="oases-view">
      <div className="source-banner" role="note">
        <strong>ONAGRI + NASA GRACE</strong> (via{" "}
        <a href="https://github.com/tanitdata/DatePalm" target="_blank" rel="noreferrer">
          tanitdata/DatePalm
        </a>
        , CC BY 4.0 / MIT) — {data.yearRange.min} → {data.yearRange.max} ({data.records.length} governorate-year observations)
      </div>

      <section className="controls">
        <label>
          <span>{locale === "ar" ? "الولاية" : locale === "fr" ? "Gouvernorat" : "Governorate"}</span>
          <select value={gov} onChange={(e) => setGov(e.target.value)}>
            {data.governorates.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
      </section>

      {latest && (
        <section className="kpi-grid">
          <article className="kpi-card">
            <span className="kpi-label">
              {latest.year} {locale === "ar" ? "إنتاج التمور" : locale === "fr" ? "Production dattes" : "Date Production"}
            </span>
            <strong className="kpi-value" dir="ltr">
              {Math.round(latest.production_tonnes).toLocaleString()} t
            </strong>
          </article>
          <article className="kpi-card warn">
            <span className="kpi-label">
              {latest.year} {locale === "ar" ? "شذوذ المياه الجوفية" : locale === "fr" ? "Anomalie nappe GRACE" : "GRACE Aquifer Anomaly"}
            </span>
            <strong className="kpi-value" dir="ltr">
              {latest.tws_anomaly_cm.toFixed(1)} cm
            </strong>
          </article>
          <article className="kpi-card warn">
            <span className="kpi-label">
              {latest.year} {locale === "ar" ? "الرصيد المقدر" : locale === "fr" ? "Stock estimé" : "Estimated Storage"}
            </span>
            <strong className="kpi-value" dir="ltr">
              {Math.round(latest.tws_estimated_mm3).toLocaleString()} Mm³
            </strong>
          </article>
          <article className="kpi-card">
            <span className="kpi-label">
              {latest.year} {locale === "ar" ? "أشهر الإجهاد الحراري" : locale === "fr" ? "Mois stress thermique" : "Heat Stress Months"}
            </span>
            <strong className="kpi-value" dir="ltr">
              {latest.heat_stress_months} / 12
            </strong>
          </article>
        </section>
      )}

      <section className="panel">
        <h2>{title} — {gov}</h2>
        <p className="panel-sub">
          {locale === "ar"
            ? "ارتفاع الإنتاج بالتوازي مع تراجع مخزون المياه الجوفية المقاس عبر الأقمار الصناعية (GRACE)"
            : locale === "fr"
              ? "Hausse des récoltes face au déclin du stock souterrain mesuré par satellite (GRACE)"
              : "Decoupling between annual date harvests (tonnes) and satellite-measured groundwater storage (GRACE)"}
        </p>

        <h3 className="subchart-title">
          {locale === "ar" ? "إنتاج التمور (طن)" : locale === "fr" ? "Production de dattes (tonnes)" : "Date Production (tonnes)"}
        </h3>
        <SimpleLineSvg
          points={rows.map((r) => ({ label: String(r.year), value: r.production_tonnes }))}
          color="#2dd4bf"
          unit="t"
        />

        <h3 className="subchart-title">
          {locale === "ar" ? "تطور المياه الجوفية (GRACE cm)" : locale === "fr" ? "Anomalie de la nappe (GRACE cm)" : "Groundwater Storage Anomaly (GRACE cm)"}
        </h3>
        <SimpleLineSvg
          points={rows.map((r) => ({ label: String(r.year), value: r.tws_anomaly_cm }))}
          color="#f59e0b"
          unit="cm"
        />
      </section>
    </div>
  );
}
