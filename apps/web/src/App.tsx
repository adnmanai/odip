import { useEffect, useMemo, useState } from "react";
import { ProFeatureGate } from "./components/ProFeatureGate";
import { TrendChart } from "./components/TrendChart";
import { LOCALE_DIR, TRANSLATIONS, type Locale } from "./i18n";
import type { ReservoirDataset, ReservoirRecord } from "./types";

export function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [dataset, setDataset] = useState<ReservoirDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedBasin, setSelectedBasin] = useState<string>("ALL");

  const t = TRANSLATIONS[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = LOCALE_DIR[locale];
  }, [locale]);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/water_reservoirs_tn.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ReservoirDataset>;
      })
      .then((data) => setDataset(data))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const basins = useMemo(() => {
    if (!dataset) return [];
    return Array.from(new Set(dataset.records.map((r) => r.basin))).sort();
  }, [dataset]);

  const years = useMemo(() => {
    if (!dataset) return [2024, 2025, 2026];
    return Array.from(new Set(dataset.records.map((r) => r.year))).sort();
  }, [dataset]);

  const filtered = useMemo(() => {
    if (!dataset) return [];
    return dataset.records.filter(
      (r) =>
        r.year === selectedYear && (selectedBasin === "ALL" || r.basin === selectedBasin)
    );
  }, [dataset, selectedYear, selectedBasin]);

  const latestByDam = useMemo(() => {
    const map = new Map<string, ReservoirRecord>();
    for (const r of filtered) {
      const prev = map.get(r.reservoir_id);
      if (!prev || r.timestamp > prev.timestamp) {
        map.set(r.reservoir_id, r);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.capacity_m3 - a.capacity_m3);
  }, [filtered]);

  const kpis = useMemo(() => {
    const totalCap = latestByDam.reduce((sum, r) => sum + r.capacity_m3, 0);
    const totalVol = latestByDam.reduce((sum, r) => sum + r.current_volume_m3, 0);
    const critical = latestByDam.filter((r) => r.fill_ratio < 0.25).length;
    return {
      fillPct: totalCap > 0 ? (totalVol / totalCap) * 100 : 0,
      volumeMm3: totalVol / 1e6,
      capacityMm3: totalCap / 1e6,
      critical,
    };
  }, [latestByDam]);

  const trendPoints = useMemo(() => {
    if (!dataset) return [];
    const byDate = new Map<string, { vol: number; cap: number }>();
    for (const r of dataset.records) {
      if (selectedBasin !== "ALL" && r.basin !== selectedBasin) continue;
      const cur = byDate.get(r.timestamp) ?? { vol: 0, cap: 0 };
      cur.vol += r.current_volume_m3;
      cur.cap += r.capacity_m3;
      byDate.set(r.timestamp, cur);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, { vol, cap }]) => ({ date, fillRatio: cap > 0 ? vol / cap : 0 }));
  }, [dataset, selectedBasin]);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div>
          <h1>{t.brand}</h1>
          <p className="subtitle">{t.subtitle}</p>
        </div>
        <div className="lang-switch" role="group" aria-label="Language">
          {(["en", "fr", "ar"] as Locale[]).map((code) => (
            <button
              key={code}
              type="button"
              className={locale === code ? "active" : ""}
              onClick={() => setLocale(code)}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {dataset?.isSample && (
        <div className="sample-banner" role="note">
          {t.sampleBadge}
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert">
          {t.errorPrefix} {error}
        </div>
      )}

      {!dataset && !error && <p className="loading">{t.loading}</p>}

      {dataset && (
        <>
          <section className="controls">
            <label>
              <span>{t.yearLabel}</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t.basinLabel}</span>
              <select
                value={selectedBasin}
                onChange={(e) => setSelectedBasin(e.target.value)}
              >
                <option value="ALL">{t.allBasins}</option>
                {basins.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="kpi-grid">
            <article className="kpi-card">
              <span className="kpi-label">{t.kpiFill}</span>
              <strong className="kpi-value">{kpis.fillPct.toFixed(1)}%</strong>
            </article>
            <article className="kpi-card">
              <span className="kpi-label">{t.kpiVolume}</span>
              <strong className="kpi-value">{kpis.volumeMm3.toFixed(1)} Mm³</strong>
            </article>
            <article className="kpi-card">
              <span className="kpi-label">{t.kpiCapacity}</span>
              <strong className="kpi-value">{kpis.capacityMm3.toFixed(0)} Mm³</strong>
            </article>
            <article className="kpi-card warn">
              <span className="kpi-label">{t.kpiCritical}</span>
              <strong className="kpi-value">
                {kpis.critical} / {latestByDam.length}
              </strong>
            </article>
          </section>

          <section className="panel">
            <h2>{t.trendTitle}</h2>
            <p className="panel-sub">{t.trendSubtitle}</p>
            <TrendChart points={trendPoints} thresholdLabel={t.thresholdLabel} />
          </section>

          <section className="panel">
            <h2>{t.tableTitle}</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t.colDam}</th>
                    <th>{t.colBasin}</th>
                    <th>{t.colGov}</th>
                    <th>{t.colVolume}</th>
                    <th>{t.colCapacity}</th>
                    <th>{t.colFill}</th>
                  </tr>
                </thead>
                <tbody>
                  {latestByDam.map((dam) => {
                    const pct = Math.round(dam.fill_ratio * 1000) / 10;
                    const level = pct < 25 ? "low" : pct < 45 ? "mid" : "high";
                    return (
                      <tr key={dam.reservoir_id}>
                        <td className="dam-name">
                          {locale === "ar" ? dam.reservoir_name_ar : dam.reservoir_name}
                        </td>
                        <td>{dam.basin}</td>
                        <td>{dam.admin_level_1}</td>
                        <td>{(dam.current_volume_m3 / 1e6).toFixed(1)}</td>
                        <td>{(dam.capacity_m3 / 1e6).toFixed(0)}</td>
                        <td>
                          <div className="bar-cell">
                            <div className="bar-track">
                              <div
                                className={`bar-fill ${level}`}
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                            <span>{pct.toFixed(1)}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <ProFeatureGate
            title={t.proTitle}
            description={t.proDesc}
            ctaLabel={t.proCta}
            note={t.proUnlockedNote}
          />
        </>
      )}
    </div>
  );
}
export default App;
